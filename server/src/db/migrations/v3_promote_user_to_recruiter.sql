-- SCRIPT TO PROMOTE A USER TO RECRUITER
-- Usage: Replace 'your_email@gmail.com' with your actual login email.

DO $$
DECLARE
    -- REPLACE THIS EMAIL WITH YOUR OWN:
    target_email CONSTANT TEXT := 'mahmoudelsalahy123@gmail.com'; 
    -- (I put a placeholder, please edit it if your email is different)
    
    target_user_id UUID;
    new_company_id UUID;
    existing_recruiter_id UUID;
BEGIN
    -- 1. Find User
    SELECT id INTO target_user_id FROM users WHERE email = target_email;

    IF target_user_id IS NULL THEN
        RAISE EXCEPTION 'User with email % not found. Please check the email address in the script.', target_email;
    END IF;

    -- 2. Update Role in Users table
    UPDATE users SET role = 'recruiter' WHERE id = target_user_id;

    -- 3. Check if Recruiter profile already exists
    SELECT id INTO existing_recruiter_id FROM recruiters WHERE user_id = target_user_id;

    IF existing_recruiter_id IS NOT NULL THEN
        RAISE NOTICE 'User is already a recruiter (Profile ID: %). Role updated.', existing_recruiter_id;
    ELSE
        -- 4. Create a dummy Company for the recruiter
        INSERT INTO companies (name, slug, industry, created_by, created_at, updated_at)
        VALUES (
            'My Company', 
            'my-company-' || substr(target_user_id::text, 1, 8), 
            'Technology', 
            target_user_id, 
            NOW(), 
            NOW()
        )
        RETURNING id INTO new_company_id;

        -- 5. Create Recruiter Profile
        INSERT INTO recruiters (user_id, company_id, company_name, position, created_at, updated_at)
        VALUES (
            target_user_id, 
            new_company_id, 
            'My Company', 
            'Hiring Manager',
            NOW(), 
            NOW()
        );

        RAISE NOTICE 'Created new Recruiter profile and Company for user %', target_email;
    END IF;

END $$;
