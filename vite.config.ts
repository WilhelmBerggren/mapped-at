import { viteStaticCopy } from "vite-plugin-static-copy";

export default {
  plugins: [
    viteStaticCopy({
      targets: [
        {
          src: "src/oauth-client-metadata.json",
          dest: ".",
          rename: { stripBase: 1 }, // strips `bin/`
        },
      ],
    }),
  ],
};
