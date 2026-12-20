import type { Entity } from "@kydrix/data";
import { createSample, isEntity } from "@kydrix/data/sample";
import type { CompileOptions } from "@kydrix/runner";
import type { Test } from "@kydrix/tdl";

const createsData = ({ steps }: Test): boolean =>
  steps.some(({ verb, section }) => verb === "entity-exists" && section === "given");

async function loadEntities(dir: string): Promise<Entity[]> {
  const { loadDataModules } = await import("@kydrix/vite-plugin");
  return (await loadDataModules(dir)).filter(isEntity);
}

/** Creates the data of the GIVEN steps with the schemas of the app, loaded only when needed. */
export async function sampleCreator(
  dir: string,
  tests: readonly Test[],
): Promise<CompileOptions["createSample"]> {
  const entities = tests.some(createsData) ? await loadEntities(dir) : [];
  return ({ entity: name, field, value }) => {
    const entity = entities.find(({ entityName }) => entityName === name);
    return entity && createSample(entity, field, value);
  };
}
