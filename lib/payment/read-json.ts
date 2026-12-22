/** Reads a small JSON body; undefined when it is too large or not JSON. */
export async function readJson(req: Request, maxLength = 32_768): Promise<unknown> {
  try {
    const body = await req.text();
    return body.length <= maxLength ? JSON.parse(body) : undefined;
  } catch {
    return undefined;
  }
}
