export const messageToken = /\{\{|\}\}|\{([a-zA-Z][a-zA-Z0-9_]*)\}|[{}]/g;
export const htmlTag = /<\/?[a-zA-Z][^>]*>/;

export function messageParameters(text) {
    const parameters = new Set();
    for (const [token, name] of text.matchAll(messageToken)) {
        if (token === "{" || token === "}") throw new Error("Unescaped message brace");
        if (name) parameters.add(name);
    }
    return [...parameters].sort();
}
