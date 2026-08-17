export function messageOf(err) {
	if (err && typeof err.message === "string") return err.message;
	return String(err);
}
