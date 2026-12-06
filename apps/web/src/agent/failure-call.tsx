import { Button, Card, Mark } from "@open-qa-stack/ui";
import type { ReactNode } from "react";
import type { Session } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { hrefTo } from "../routing/route.ts";

/**
 * What a session that ended with failures calls for, under its summary: how many of its tests failed at their first
 * run, then the way to the tests that failed and, first, to the review of the tests it wrote. Nothing for a session
 * whose tests all passed.
 *
 * @param props - The session.
 * @returns The call, or nothing.
 */
export function FailureCall({ session }: { readonly session: Session }): ReactNode {
  const tests = session.result?.tests ?? [];
  const failed = tests.filter(({ verdict }) => verdict === "failed").length;
  if (failed === 0) return undefined;
  return (
    <Card padding="none" label={t("session.failures.title", { count: failed })}>
      <div className="failure-call">
        <Mark state="failing" />
        <p className="failure-call-text">
          <b>{t("session.failures.title", { count: failed })}</b>
          <span>{t("session.failures.note")}</span>
        </p>
        <span className="failure-call-actions">
          <Button href={hrefTo("/tests", { outcome: "failed" })}>{t("session.failures.see")}</Button>
          <Button variant="primary" href={hrefTo("/review")}>
            {t("session.failures.review", { count: tests.length })}
          </Button>
        </span>
      </div>
    </Card>
  );
}
