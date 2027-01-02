/** A meal's name inside a sentence; one that starts with an acronym keeps its capitals. */
export function mealInSentence(name: string): string {
  const second = name.charAt(1);
  if (second !== second.toLowerCase()) return name;

  return name.charAt(0).toLowerCase() + name.slice(1);
}
