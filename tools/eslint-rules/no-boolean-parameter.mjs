const nullishTypes = new Set(["TSUndefinedKeyword", "TSNullKeyword"]);

const isBooleanType = (type) => {
  if (type.type === "TSBooleanKeyword") return true;
  if (type.type !== "TSUnionType") return false;
  return (
    type.types.some(({ type: member }) => member === "TSBooleanKeyword") &&
    type.types.every(
      ({ type: member }) =>
        member === "TSBooleanKeyword" || nullishTypes.has(member),
    )
  );
};

const isBooleanLiteral = (node) =>
  node.type === "Literal" && typeof node.value === "boolean";

const booleanParameterName = (parameter) => {
  if (parameter.type === "TSParameterProperty") {
    return booleanParameterName(parameter.parameter);
  }
  if (parameter.type === "AssignmentPattern") {
    if (isBooleanLiteral(parameter.right) && parameter.left.name) {
      return parameter.left.name;
    }
    return booleanParameterName(parameter.left);
  }
  if (parameter.type !== "Identifier") return undefined;
  const annotation = parameter.typeAnnotation?.typeAnnotation;
  return annotation && isBooleanType(annotation) ? parameter.name : undefined;
};

const isCheckedFunction = (node) => {
  const { parent } = node;
  switch (parent.type) {
    case "VariableDeclarator":
      return parent.init === node;
    case "MethodDefinition":
      return parent.kind !== "set";
    case "Property":
      return parent.method && parent.kind !== "set";
    default:
      return false;
  }
};

export default {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      booleanParameter:
        "Boolean parameter '{{name}}': expose two named operations instead.",
    },
  },
  create(context) {
    const report = (node) => {
      for (const parameter of node.params) {
        const name = booleanParameterName(parameter);
        if (name) {
          context.report({
            node: parameter,
            messageId: "booleanParameter",
            data: { name },
          });
        }
      }
    };
    const reportWhenCheckedFunction = (node) => {
      if (isCheckedFunction(node)) report(node);
    };

    return {
      FunctionDeclaration: report,
      TSDeclareFunction: report,
      FunctionExpression: reportWhenCheckedFunction,
      ArrowFunctionExpression: reportWhenCheckedFunction,
      TSEmptyBodyFunctionExpression: reportWhenCheckedFunction,
    };
  },
};
