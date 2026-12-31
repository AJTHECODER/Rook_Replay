// The text of a file the player picked. PGN files of older chess programs are in Latin-1 (that is what the PGN standard says), newer ones in UTF-8.
export async function readTextFile(file) {
  const bytes = await file.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
}
