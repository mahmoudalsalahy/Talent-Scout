import pool from "../src/config/db";

async function getSchema() {
  try {
    const tablesQuery = `
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `;
    const tables = await pool.query(tablesQuery);

    console.log("\n=== DATABASE TABLES ===\n");

    for (const table of tables.rows) {
      const tableName = table.table_name;
      console.log(`\nTable: ${tableName}`);
      console.log("-".repeat(50));

      const columnsQuery = `
        SELECT
          column_name,
          data_type,
          character_maximum_length,
          is_nullable,
          column_default
        FROM information_schema.columns
        WHERE table_schema = 'public'
        AND table_name = $1
        ORDER BY ordinal_position;
      `;
      const columns = await pool.query(columnsQuery, [tableName]);

      for (const col of columns.rows) {
        const nullable = col.is_nullable === "YES" ? "NULL" : "NOT NULL";
        const defaultVal = col.column_default ? ` DEFAULT ${col.column_default}` : "";
        const length = col.character_maximum_length
          ? `(${col.character_maximum_length})`
          : "";
        console.log(
          `  - ${col.column_name}: ${col.data_type}${length} ${nullable}${defaultVal}`
        );
      }

      const fkQuery = `
        SELECT
          kcu.column_name,
          ccu.table_name AS foreign_table,
          ccu.column_name AS foreign_column
        FROM information_schema.table_constraints AS tc
        JOIN information_schema.key_column_usage AS kcu
          ON tc.constraint_name = kcu.constraint_name
        JOIN information_schema.constraint_column_usage AS ccu
          ON ccu.constraint_name = tc.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_name = $1;
      `;
      const fks = await pool.query(fkQuery, [tableName]);

      if (fks.rows.length > 0) {
        console.log("\n  Foreign Keys:");
        for (const fk of fks.rows) {
          console.log(
            `     ${fk.column_name} -> ${fk.foreign_table}(${fk.foreign_column})`
          );
        }
      }
    }

    console.log("\nSchema extraction complete!\n");
  } catch (error) {
    console.error("Error:", error);
  } finally {
    await pool.end();
  }
}

getSchema();

