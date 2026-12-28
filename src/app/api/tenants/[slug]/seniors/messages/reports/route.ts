import type { NextRequest } from "next/server";
import { matrixReviewerReports } from "@/infrastructure/seniors/seniors-matrix-transport";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest,ctx:{params:Promise<{slug:string}>}){return matrixReviewerReports(req,(await ctx.params).slug);}
