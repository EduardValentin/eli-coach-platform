export type PublishedProduct = { title: string; slug: string };

type SeedRecord = { file: string };

// What store-seed prints once the products are published: `publish` names the
// record for `clean-up`, `start` speaks the setup contract, whose `stop` finds
// the record under PARITY_OUT.
export type HandOff = {
  published(run: SeedRecord, products: PublishedProduct[]): object;
  cleanUpPending(run: SeedRecord): object;
};

export const PUBLISH_HAND_OFF: HandOff = {
  published: (run, products) => ({ record: run.file, products }),
  cleanUpPending: (run) => ({ record: run.file }),
};

export const SETUP_HAND_OFF: HandOff = {
  published: () => ({ teardown: true }),
  cleanUpPending: () => ({ teardown: true }),
};
