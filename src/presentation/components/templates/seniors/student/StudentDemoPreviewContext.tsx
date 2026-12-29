"use client";
import { createContext, useContext, type ReactNode } from "react";
const StudentDemoPreviewContext = createContext(false);
export function StudentDemoPreviewProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <StudentDemoPreviewContext.Provider value={enabled}>{children}</StudentDemoPreviewContext.Provider>;
}
export function useStudentDemoPreview() { return useContext(StudentDemoPreviewContext); }
