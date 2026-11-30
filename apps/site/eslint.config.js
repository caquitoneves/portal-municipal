import reactHooks from "eslint-plugin-react-hooks";
import base from "../../eslint.config.js";

export default [
  { ignores: [".next/**", "next-env.d.ts"] },
  ...base,
  reactHooks.configs.flat.recommended,
];
