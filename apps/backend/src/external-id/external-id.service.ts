import type { CreatePersonExternalId, PersonExternalId } from "@genealogy/core";
import { personExternalIds, type Database } from "@genealogy/db";
import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { asc, eq } from "drizzle-orm";

import { DRIZZLE } from "../database/database.module.js";
import { isUniqueViolation } from "../database/unique-violation.js";

/** A person's ids in other systems — see `personExternalIds` in the schema. */
@Injectable()
export class ExternalIdService {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async list(personId: string): Promise<PersonExternalId[]> {
    const rows = await this.db
      .select()
      .from(personExternalIds)
      .where(eq(personExternalIds.personId, personId))
      .orderBy(asc(personExternalIds.system), asc(personExternalIds.value));
    return rows.map(({ createdAt: _createdAt, ...row }) => row as PersonExternalId);
  }

  async add(input: CreatePersonExternalId): Promise<void> {
    try {
      await this.db.insert(personExternalIds).values(input);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new BadRequestException("This person already has that external id");
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    await this.db.delete(personExternalIds).where(eq(personExternalIds.id, id));
  }
}
