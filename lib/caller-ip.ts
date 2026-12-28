/** Railway's edge sets x-real-ip to the caller's address. For limits only. */
export const callerIp = (req: Request): string => req.headers.get("x-real-ip")?.trim().slice(0, 64) || "unknown";
