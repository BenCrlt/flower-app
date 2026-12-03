import type { CodegenConfig } from "@graphql-codegen/cli";

const config: CodegenConfig = {
  overwrite: true,
  schema: "../server/generated/schema.gql",
  documents: "src/**/*.graphql",
  generates: {
    "src/generated/": {
      preset: "client",
      config: {
        useTypeImports: true,
      },
    },
  },
  // Sortie formatée comme le reste du code : le contrôle CI des fichiers
  // générés compare au fichier commité.
  hooks: {
    afterAllFileWrite: ["prettier --write"],
  },
};

export default config;
