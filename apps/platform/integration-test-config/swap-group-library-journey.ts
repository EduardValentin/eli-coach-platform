import type { SwapGroupView } from "~/bounded-contexts/programs/nutrition-library/public/swap-groups";

import { LIBRARY_PAGE, VISITOR } from "./food-library-journey";
import { pageDataIn } from "./page-data";
import type { AccountSession, PlatformRig } from "./platform-rig";

type Requester = AccountSession | typeof VISITOR;

export type SwapGroupFields = {
  name: string;
  foodIds: string[];
};

export type SwapGroupRow = {
  id: string;
  name: string;
  ownerSubjectId: string;
  foodNames: string[];
  createdAt: Date;
  updatedAt: Date;
};

export const SWAP_GROUPS_API = "/api/coach/swap-groups";

const LIBRARY_PAGE_ROUTE = "/ui/coach/nutrition/nutrition-page";

const SWAP_GROUP_ROW_SELECTION = `select groups.id, groups.name,
  array(select foods.name::text from app.food_swap_group_members members
    join app.foods on foods.id = members.food_id
    where members.swap_group_id = groups.id
    order by lower(foods.name)) as "foodNames",
  groups.created_at as "createdAt", groups.updated_at as "updatedAt",
  owners.auth_subject_id as "ownerSubjectId"
  from app.food_swap_groups groups
  join app.accounts owners on owners.id = groups.owner_account_id
  order by lower(groups.name), owners.auth_subject_id, groups.id`;

export class SwapGroupLibraryJourney {
  constructor(private readonly rig: PlatformRig) {}

  create(requester: Requester, fields: unknown): Promise<Response> {
    return this.send(requester, SWAP_GROUPS_API, this.writeOf("POST", fields));
  }

  async createAccepted(
    requester: AccountSession,
    fields: SwapGroupFields,
  ): Promise<SwapGroupRow> {
    const response = await this.create(requester, fields);

    if (response.status !== 200) {
      throw new Error(
        `Creating ${fields.name} answered ${response.status}: ${await response.text()}`,
      );
    }

    const { swapGroupId } = await response.json();
    const created = (await this.swapGroupRows()).find(
      ({ id }) => id === swapGroupId,
    );

    if (!created) {
      throw new Error(`${fields.name} was not stored.`);
    }

    return created;
  }

  edit(
    requester: Requester,
    swapGroupId: string,
    fields: unknown,
  ): Promise<Response> {
    return this.send(
      requester,
      `${SWAP_GROUPS_API}/${swapGroupId}`,
      this.writeOf("PUT", fields),
    );
  }

  delete(requester: Requester, swapGroupId: string): Promise<Response> {
    return this.send(requester, `${SWAP_GROUPS_API}/${swapGroupId}`, {
      method: "DELETE",
    });
  }

  async swapGroupsOnLibraryPage(
    requester: AccountSession,
  ): Promise<SwapGroupView[]> {
    const page = await pageDataIn<{ swapGroups: SwapGroupView[] }>(
      await this.send(requester, `${LIBRARY_PAGE}.data`, { method: "GET" }),
      LIBRARY_PAGE_ROUTE,
    );

    return page.swapGroups;
  }

  swapGroupRows(): Promise<SwapGroupRow[]> {
    return this.rig.suite.postgres.queryRows<SwapGroupRow>({
      sql: SWAP_GROUP_ROW_SELECTION,
      values: [],
    });
  }

  private writeOf(method: "POST" | "PUT", fields: unknown): RequestInit {
    return {
      body: typeof fields === "string" ? fields : JSON.stringify(fields),
      headers: { "Content-Type": "application/json" },
      method,
    };
  }

  private send(
    requester: Requester,
    target: string,
    init: RequestInit,
  ): Promise<Response> {
    if (requester === VISITOR) {
      return this.rig.suite.request(
        new Request(this.rig.suite.url(target), init),
      );
    }

    return this.rig.requestAs(requester, target, init);
  }
}
