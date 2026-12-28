import { library, changeNotebook, Conflict } from "@/src/server";
export const dynamic = "force-dynamic";
export function GET() {
	try {
		return Response.json(library(), { headers: { "Cache-Control": "no-store" } });
	} catch {
		return Response.json(
			{ error: "Cannot read the notebook. Check the library files before retrying." },
			{ status: 500 },
		);
	}
}
export async function POST(request: Request) {
	try {
		if (!request.headers.get("content-type")?.startsWith("application/json"))
			return new Response(null, { status: 415 });
		return Response.json(changeNotebook(await request.json()));
	} catch (error) {
		return Response.json(
			{ error: error instanceof Error ? error.message : "Could not save the library." },
			{ status: error instanceof Conflict ? 409 : 400 },
		);
	}
}
