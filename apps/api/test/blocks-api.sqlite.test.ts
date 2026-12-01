import { SQLITE } from "@open-qa-stack/store/testing";
import { blocksApiSuite } from "./suites/blocks-api.ts";

blocksApiSuite(SQLITE);
