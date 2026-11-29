import type { Defect, DefectReport, DefectStorePort } from "@open-qa-stack/domain";

/** The defects a person reported, kept in memory, the latest first. */
export class MemoryDefectStore implements DefectStorePort {
  readonly #defects: Defect[] = [];

  list(): Promise<Defect[]> {
    return Promise.resolve([...this.#defects].reverse());
  }

  get(id: string): Promise<Defect | undefined> {
    return Promise.resolve(this.#defects.find((defect) => defect.id === id));
  }

  add(report: DefectReport, at: string): Promise<Defect> {
    const defect: Defect = { ...report, id: `D-${this.#defects.length + 1}`, status: "open", openedAt: at, version: 1 };
    this.#defects.push(defect);
    return Promise.resolve(defect);
  }

  set(defect: Defect): Promise<boolean> {
    const at = this.#defects.findIndex(({ id, version }) => id === defect.id && version === defect.version - 1);
    if (at >= 0) this.#defects[at] = defect;
    return Promise.resolve(at >= 0);
  }
}
