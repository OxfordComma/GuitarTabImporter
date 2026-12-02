// Client-side fetch + JSON that throws on a non-2xx response.
// The error uses the API's { error } message when present and carries the HTTP status.
export async function requestJson(url, options = {}) {
	const res = await fetch(url, options)
	const data = await res.json().catch(() => null)
	if (!res.ok) {
		const error = new Error(data?.error ?? `${options.method ?? 'GET'} ${url} failed (${res.status})`)
		error.status = res.status
		throw error
	}
	return data
}
