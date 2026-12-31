import type { APIRoute } from "astro";
import { pages, renderError } from "../../error-pages";

export const getStaticPaths = (): { params: { code: string } }[] =>
    Object.keys(pages).map(code => ({ params: { code } }));
export const GET: APIRoute = async ({ params }) =>
    new Response(await renderError(params.code!), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
    });
