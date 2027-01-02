type NamedIngredient = {
  name: string;
  /** Null when the name alone tells it apart in its recipe. */
  method: string | null;
};

export function ingredientName({ name, method }: NamedIngredient): string {
  return method === null ? name : `${name} (${method})`;
}

export function ingredientLabel(
  ingredient: NamedIngredient,
  recipeName: string,
): string {
  return `${ingredientName(ingredient)} in ${recipeName}`;
}
