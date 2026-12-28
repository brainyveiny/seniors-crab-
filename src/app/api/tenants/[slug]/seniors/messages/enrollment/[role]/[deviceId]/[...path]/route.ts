import type { NextRequest } from "next/server";
import { matrixEnrollmentProxy } from "@/infrastructure/seniors/seniors-matrix-transport";
export const dynamic="force-dynamic";
type Context={params:Promise<{slug:string;role:string;deviceId:string;path:string[]}>};
async function proxy(req:NextRequest,ctx:Context){const p=await ctx.params;return matrixEnrollmentProxy(req,p.slug,p.role,p.deviceId,p.path)}
export const GET=proxy;export const POST=proxy;export const PUT=proxy;
