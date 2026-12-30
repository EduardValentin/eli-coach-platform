export function nameMatchesSearch(name: string, query: string): boolean {
  return searchable(name).includes(searchable(query));
}

export function compareNames(one: string, other: string): number {
  return one.localeCompare(other, undefined, { sensitivity: "base" });
}

function searchable(text: string): string {
  return text.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}
