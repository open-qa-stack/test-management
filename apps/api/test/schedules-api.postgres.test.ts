import { POSTGRES } from "@open-qa-stack/store/testing";
import { schedulesApiSuite } from "./suites/schedules-api.ts";

schedulesApiSuite(POSTGRES);
