import { useEffect, useState } from "react";
import { authStorage, readAuthState } from "../config/authStorage";

export function useAuthState() {
  const [authState, setAuthState] = useState(readAuthState);

  useEffect(() => {
    const unsubscribe = authStorage.subscribe(() => {
      setAuthState(readAuthState());
    });
    return () => {
      unsubscribe();
    };
  }, []);

  return authState;
}
