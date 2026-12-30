"use client";
import { createContext, useContext } from "react";

/** De quién son los borradores que se leen y se guardan: el id de quien tiene la sesión. Lo pone `AppShell`. */
export const DraftOwnerContext = createContext<string | null>(null);
export const useDraftOwner = () => useContext(DraftOwnerContext);
