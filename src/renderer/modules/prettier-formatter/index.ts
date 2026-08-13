export {
  registerPrettierFormattingProviders,
  disposePrettierFormattingProviders,
  setFormattingUiHooks,
  type FormattingUiHooks,
} from "./providers/monacoFormattingProvider";

export {
  invalidatePrettierConfigCache,
  isPrettierConfigFile,
} from "./services/configLoader";

export { prettierService } from "./services/prettierService";

export {
  isFormattableFile,
  resolveSupportedLanguage,
} from "./utils/languageParserMap";

export type {
  PrettierOptionsConfig,
  FormatResult,
  SupportedLanguage,
} from "./types";