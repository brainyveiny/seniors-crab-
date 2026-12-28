import type { NextRequest } from "next/server";
import { matrixSession } from "@/infrastructure/seniors/seniors-matrix-transport";
export const dynamic="force-dynamic";
export async function POST(req:NextRequest,ctx:{params:Promise<{slug:string}>}){return matrixSession(req,(await ctx.params).slug,req.nextUrl.searchParams.get("role")||"");}
