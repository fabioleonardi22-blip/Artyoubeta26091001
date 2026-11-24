// Choose sources for the assigned section instead of defaulting every section to schools.
export function sourcesForCategory(sources, category) {
  const types = category === "Dentro l'improv" ? ["technique"] : category === "Impro People" ? ["person"] : ["school"];
  return sources.filter(source => types.includes(source.type));
}

// Retry rejected subjects with explicit feedback; never weaken duplicate checks.
export async function proposeUnique({prompt, generate, validate, attempts = 5}) {
  const rejected = [];
  for (let attempt = 0; attempt < attempts; attempt++) {
    const feedback = rejected.length ? `\nPROPOSTE GIÀ SCARTATE (NON RIPROPORRE PERSONE, ISTITUZIONI, TEMI O TAGLI): ${JSON.stringify(rejected)}\nScegli un soggetto diverso e documentato dalle fonti. Cambiare soltanto titolo, ordine delle parole o città non basta.` : "";
    const article = await generate(prompt + feedback);
    try {
      await validate(article);
      return article;
    } catch (error) {
      if (!/^(Articolo ripetuto:|Argomento già pubblicato:)/.test(error.message) || attempt === attempts - 1) throw error;
      rejected.push({title:article.title, excerpt:article.excerpt || '', reason:error.message});
    }
  }
}
