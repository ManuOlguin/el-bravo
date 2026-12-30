"use client";
import { createContext, useContext } from "react";

/** Notificaciones sin ver. Lo carga `UnreadProvider`; fuera del shell es 0. */
export const UnreadContext = createContext(0);
export const useUnread = () => useContext(UnreadContext);
