import { useContext, useState, type ReactNode } from "react";
import type { ConfiguredApplication } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { accountsReport } from "./accounts-report.ts";
import { EditContext } from "./configuration-edit.ts";

/**
 * The button that tests the accounts of an application, and what it found once pressed: whether each account has a value
 * for its identifier and its password, and whether the address of each environment answers, which it tests at once.
 *
 * @param props - Where the application is in the draft, and the application.
 * @returns The button and what it found; nothing for an application without an account.
 */
export function AccountsTest({ at, application }: { readonly at: string; readonly application: ConfiguredApplication }): ReactNode {
  const { checkAddress, addressChecks, secrets, values } = useContext(EditContext);
  const [asked, setAsked] = useState(false);
  if ((application.authentication.accounts ?? []).length === 0) return null;
  const { pointers, lines } = accountsReport(at, application, { values, secrets, addressChecks });
  return (
    <div className="row accounts-test">
      <button
        type="button"
        className="btn sm"
        data-pointers={pointers.join(" ")}
        disabled={pointers.length === 0}
        onClick={(event) => {
          setAsked(true);
          checkAddress!(event);
        }}
      >
        {t("configuration.accounts.test")}
      </button>
      {asked && (
        <ul className="small" role="status">
          {lines.map(({ name, found }, index) => (
            <li key={index}>
              <b>{name}</b> {found}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
