import { orderedPersonCards, PERSON_SIDE_CARDS, type PersonCard } from "@genealogy/core";
import { ReadOnlyProvider } from "@genealogy/ui/lib/read-only";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { useConfigurableOptions } from "../../lib/configurable-options";
import { usePermissions } from "../../lib/permissions";
import { usePersonName } from "../../lib/person-name";
import { usePersonSettings } from "../../lib/person-settings";
import {
  associationsQuery,
  citationsQuery,
  eventsQuery,
  namesQuery,
  personByIdQuery,
  prefetchPersonPage,
  recentPeopleQuery,
  relativesQuery,
  researchNotesQuery,
  sourcesQuery,
  unionsQuery,
} from "../../lib/queries";
import { recordPersonView } from "../../server/functions/profile.functions";
import { AssociationsCard } from "./-associations-card";
import { CitationsSection } from "./-citations-section";
import { ConsistencyWarnings } from "./-consistency-warnings";
import { ExternalIdsCard } from "./-external-ids-card";
import { FamilyCard } from "./-family-card";
import { PersonPhotosCard } from "./-immich-photos-card";
import { LifeEventsCard } from "./-life-events-card";
import { PersonDetailsCard } from "./-person-details-card";
import { PersonHeaderCard } from "./-person-header-card";
import { RecordsCard } from "./-records-card";
import { ResearchNotesSection } from "./-research-notes-section";

export const Route = createFileRoute("/people/$personId")({
  // `?edit=true` opens Personal details in its form: set when a blank person was just created.
  validateSearch: (search: Record<string, unknown>): { edit?: boolean } =>
    search.edit === true ? { edit: true } : {},
  // Prefetch what the page reads into the shared query cache, so it renders
  // with its data instead of a loading state — and with preload-on-intent
  // (router.tsx), usually before the link is even clicked. `prefetchQuery`,
  // not `ensureQueryData`: it never throws, so a failed request still lands
  // in the page's own inline error state rather than an error route.
  loader: ({ context: { queryClient }, params: { personId } }) =>
    prefetchPersonPage(queryClient, personId),
  component: PersonDetailRoute,
});

/**
 * The person-detail page: one full-width identity header, then everything
 * else in a two-column grid — a wide main column (Names & gender, Birth,
 * Living status & death, Photos, Life events, Sources & citations, Research
 * notes) and a narrower one holding the Family card — each column in the
 * order Settings → Person page sets, minus the cards it hides. Each card owns its own
 * data-fetching, form state and mutations (see each `-*.tsx` file next to
 * this one); this file's only job is fetching the shared read models once
 * and wiring one `refresh` callback everything below can call after a write.
 */
function PersonDetailRoute() {
  const { t } = useTranslation();
  const { formatFullName } = usePersonName();
  const { personId } = Route.useParams();
  const { edit = false } = Route.useSearch();
  const queryClient = useQueryClient();
  const { canEdit, isAdmin } = usePermissions();
  const personSettings = usePersonSettings();
  const navigate = useNavigate();

  // Remembered for the Overview's "Continue where you left off" — fire and
  // forget: a failed save mustn't get in the way of the page.
  useEffect(() => {
    recordPersonView({ data: { personId } })
      .then(() => queryClient.invalidateQueries({ queryKey: recentPeopleQuery().queryKey }))
      .catch(() => {});
  }, [personId, queryClient]);

  const person = useQuery(personByIdQuery(personId));
  const relatives = useQuery(relativesQuery(personId));
  const names = useQuery(namesQuery(personId));
  const events = useQuery(eventsQuery(personId));
  const unions = useQuery(unionsQuery(personId));
  const sourcesList = useQuery(sourcesQuery());
  const citationsList = useQuery(citationsQuery(personId));
  const researchNotesList = useQuery(researchNotesQuery(personId));
  const associationsList = useQuery(associationsQuery(personId));
  const options = useConfigurableOptions();

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["person", "byId", personId] }),
      queryClient.invalidateQueries({ queryKey: ["person", "relatives", personId] }),
      queryClient.invalidateQueries({ queryKey: ["person", "list"] }),
      queryClient.invalidateQueries({ queryKey: ["person", "tree"] }),
      queryClient.invalidateQueries({ queryKey: ["person", "listTitlePrefixes"] }),
      queryClient.invalidateQueries({ queryKey: ["person", "listSuffixes"] }),
      queryClient.invalidateQueries({ queryKey: ["person", "listNames", personId] }),
      queryClient.invalidateQueries({ queryKey: ["person", "listEvents", personId] }),
      queryClient.invalidateQueries({ queryKey: ["person", "listUnions", personId] }),
      queryClient.invalidateQueries({ queryKey: ["source", "listSources"] }),
      queryClient.invalidateQueries({ queryKey: ["source", "listCitations", personId] }),
      queryClient.invalidateQueries({ queryKey: ["researchNote", "listNotes", personId] }),
      queryClient.invalidateQueries({ queryKey: ["association", "list", personId] }),
    ]);
  };

  if (person.isPending) {
    return <p className="text-muted-foreground">{t("person.detail.loading")}</p>;
  }
  if (person.isError) {
    return (
      <p className="text-destructive">
        {t("person.detail.loadError", { message: person.error.message })}
      </p>
    );
  }

  const parents = relatives.data?.parents ?? [];
  const spouses = relatives.data?.spouses ?? [];
  const children = relatives.data?.children ?? [];
  const siblings = relatives.data?.siblings ?? [];
  const unionRows = unions.data ?? [];
  const nicknames = (names.data ?? [])
    .filter((name) => name.nameType === "nickname")
    .map((name) => name.given);
  // Nobody already related (in any direction) should be offered again as a pick.
  const excludeIds = new Set([
    personId,
    ...parents.map((p) => p.id),
    ...spouses.map((p) => p.id),
    ...children.map((p) => p.id),
    ...siblings.map((p) => p.id),
  ]);
  // Mirrors the guard in PersonService.remove — a union can outlive the
  // SPOUSE_OF edge it came from (see unlinkSpouse), so it counts too.
  const canDelete =
    isAdmin &&
    parents.length === 0 &&
    spouses.length === 0 &&
    children.length === 0 &&
    unionRows.length === 0;

  // Every card, by its key in Settings → Person page ("Which cards show,
  // and in what order"); `orderedPersonCards` says which and in what order,
  // and each goes in its fixed column.
  const cardElements: Record<PersonCard, ReactNode> = {
    details: (
      <PersonDetailsCard
        person={person.data}
        names={names.data ?? []}
        unions={unions.data ?? []}
        spouses={spouses}
        childCount={children.length}
        options={options.data ?? []}
        onChanged={refresh}
        startInEdit={edit}
        // Drop `?edit` once done, so Back or a reload doesn't reopen the form.
        onEditDone={() => {
          if (!edit) return;
          void navigate({
            to: "/people/$personId",
            params: { personId },
            replace: true,
            resetScroll: false,
          });
        }}
      />
    ),
    photos: <PersonPhotosCard personId={personId} />,
    lifeEvents: (
      <LifeEventsCard
        personId={personId}
        events={events.data ?? []}
        unions={unions.data ?? []}
        spouses={spouses}
        parents={parents}
        personChildren={children}
        showFamilyEvents={personSettings.showFamilyEventsInTimeline}
        person={person.data}
        citations={citationsList.data ?? []}
        sourcesList={sourcesList.data ?? []}
        options={options.data ?? []}
        onChanged={refresh}
      />
    ),
    // A living person is name-only for a Viewer; their records are hidden too.
    records: person.data.redacted ? null : (
      <RecordsCard person={person.data} options={options.data ?? []} onChanged={refresh} />
    ),
    citations: (
      <CitationsSection
        personId={personId}
        citations={citationsList.data ?? []}
        sourcesList={sourcesList.data ?? []}
        names={names.data ?? []}
        events={events.data ?? []}
        unions={unions.data ?? []}
        associations={associationsList.data?.own ?? []}
        options={options.data ?? []}
        onChanged={refresh}
      />
    ),
    associations: (
      <AssociationsCard
        personId={personId}
        own={associationsList.data?.own ?? []}
        appearances={associationsList.data?.appearances ?? []}
        events={events.data ?? []}
        unions={unions.data ?? []}
        spouses={spouses}
        options={options.data ?? []}
        onChanged={refresh}
      />
    ),
    researchNotes: (
      <ResearchNotesSection
        personId={personId}
        notes={researchNotesList.data ?? []}
        options={options.data ?? []}
        onChanged={refresh}
      />
    ),
    family: (
      <FamilyCard
        personId={personId}
        parents={parents}
        spouses={spouses}
        childRelatives={children}
        siblings={siblings}
        extended={relatives.data}
        excludeIds={excludeIds}
        options={options.data ?? []}
        unions={unions.data ?? []}
        onChanged={refresh}
      />
    ),
    externalIds: <ExternalIdsCard personId={personId} />,
  };
  const shownCards = orderedPersonCards(personSettings);
  const column = (side: boolean) =>
    shownCards
      .filter((card) => PERSON_SIDE_CARDS.includes(card) === side)
      .map((card) => <Fragment key={card}>{cardElements[card]}</Fragment>);

  // A Viewer sees the same page, read-only — every card's fields, Save,
  // Add and Remove follow `ReadOnlyProvider` (see packages/ui).
  return (
    <ReadOnlyProvider readOnly={!canEdit}>
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <nav
            className="flex items-center gap-1.5 text-sm text-muted-foreground"
            aria-label={t("person.detail.breadcrumb")}
          >
            <Link to="/people" className="hover:text-foreground">
              {t("people.title")}
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-foreground">
              {formatFullName({ ...person.data, nickname: nicknames })}
            </span>
          </nav>
          <Link
            to="/people/$personId/print"
            params={{ personId }}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            {t("person.detail.printSummary")}
          </Link>
        </div>
        <PersonHeaderCard
          person={person.data}
          names={names.data ?? []}
          citations={citationsList.data ?? []}
          sourcesList={sourcesList.data ?? []}
          events={events.data ?? []}
          parents={parents}
          spouses={spouses}
          childCount={children.length}
          onChanged={refresh}
          canDelete={canDelete}
          onDeleted={() => navigate({ to: "/people" })}
        />
        {canEdit && (
          <ConsistencyWarnings
            person={person.data}
            events={events.data ?? []}
            unions={unionRows}
            spouses={spouses}
            parents={parents}
            personChildren={children}
            siblings={siblings}
            options={options.data ?? []}
          />
        )}
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <div className="space-y-6">{column(false)}</div>
          <div className="space-y-6">{column(true)}</div>
        </div>
      </div>
    </ReadOnlyProvider>
  );
}
