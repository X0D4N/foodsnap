# Member One: contract handoff and open questions

The brief names the routes but not the JSON shapes. Member One built a **provisional** contract in
`web/src/lib/contract/schema.ts` and a mock that obeys it. Nothing here is an agreed team API until the
owner confirms it. Replace the schema file and the mock together.

## Routes used by the frontend

| Route | Used by | Provisional assumption (confirm or replace) |
| --- | --- | --- |
| `POST /v1/analyze` | capture | multipart field `image`; returns `{ job_id }`; not retried automatically |
| `GET /v1/jobs/{id}` | job view | returns `{ id, status, meal, error }`; `meal` is included when `succeeded` |
| `PATCH /v1/meals/{mid}/items/{iid}` | correction | body `{ name?, grams? }`; returns the **full** updated meal |
| `GET /v1/foods/search?q=` | correction | returns `{ items: [{ id, name, dataset, descriptor, kcal_per_100g, score }] }` |
| `GET /v1/profile`, `PUT /v1/profile` | profile | `{ allergies, diets, training_consent, updated_at }` |
| `GET /v1/meals?cursor=&limit=` | history | `{ items: Meal[], next_cursor }`. Assumes list items carry the full meal |
| `GET /v1/meals/daily?date=&tz=` | history totals | `{ date, timezone, meal_count, totals }` |
| `DELETE /v1/me/data` | privacy | `202 { status: "accepted" }` or `200 { status: "completed" }` |

Not used: `GET /v1/barcode/{code}` (Tier 3).

## Member 2 proposal for the Identify stage (not yet agreed)

`ml/` produces, for one photo, `{status, provider, model, prompt_version, schema_version, items, attempts, cache_hit, total_cost_usd}`.
`items` follow `ml/schemas/identify-v1.json`: name, visible and hidden ingredients (with confidence), estimated grams, confidence and an optional bbox.
Member 4 decides how this maps onto `PipelineContext`. Member 2 adds no nutrition values and no allergen flags.

## Questions for Member Four (API, database, allergen engine)

1. **Upload field name, size limit, accepted types.** Frontend assumes `image`, 10 MB, JPEG/PNG/WebP, no HEIC.
2. **Job id field name** (`job_id` vs `id`) and whether a job can be cancelled. The UI offers no cancel.
3. **Meal by id.** The brief has no `GET /v1/meals/{id}`. The UI reopens history rows from the list payload. Please confirm list items are complete meals, or add a route.
4. **Correction response.** Assumed to be the full meal. If it is partial, specify the refetch route.
5. **Food selection in PATCH.** The UI can only send `name` (and `grams`). A `food_id` field would let users pick a specific database entry. Until then, the UI says so.
6. **Mask encoding and coordinates.** Assumed normalised polygon points (0..1) against the oriented image. Confirm format, orientation and whether `width`/`height` are the oriented size.
7. **Intervals.** Assumed `bounds {low, high}` or `symmetric {margin}` on a value. Confirm which the backend emits and what each means.
8. **Safety block.** Assumed `status: checked | unknown | failed`, `profile_applied`, and matches with `kind`, `key`, `item_id`, `ingredient`, `source`. Confirm the diet and allergen key vocabulary (the brief lists allergen groups, but not the diet values' exact encodings).
9. **Timezone parameter.** The UI sends the browser IANA timezone as `tz` and the local `date`. Confirm the parameter names and boundary rules.
10. **Pagination.** Assumed opaque `cursor`, `limit` up to 10. Confirm the maximum page size.
11. **Errors.** The frontend tolerates `{ error: { message } }` or `{ detail }` and maps status codes. Confirm the envelope and the error code list.
12. **Deletion.** Confirm whether `accepted` ever resolves to `completed`, how the client learns that, and whether the session must end. Confirm the deletion scope matches the copy on `/privacy`.
13. **Retention.** The UI shows "not yet published". Please provide the photo retention window.
14. **Image URLs.** Confirm signed URL expiry and whether a refresh route exists.

## Questions for Member Three (GPU, masks, correction model)

1. Which stage names appear in `meal.stages`? The UI knows `identify`, `segment`, `portion`, `match`, `allergen`.
2. When SAM 2 or the GPU service is down, is the item list still returned with `mask: null`? (The UI assumes yes.)
3. Are calibrated intervals available only after the correction model ships? Until then the UI shows no range.

## Questions for Member Two (VLM, evaluation)

1. The gate command, fixtures, baseline and thresholds for labelled PRs. Until supplied, CI marks such PRs **blocked**.
2. The VLM schema-validation target (brief: at least 98%, to be measured first).

## Contract drift control

- Mock and live share one interface (`web/src/lib/api/types.ts`).
- `web/src/lib/__tests__/contract.test.ts` checks every mock scenario against the same zod schemas the live adapter uses.
- When Member Four publishes OpenAPI, generate types from it and point the contract test at the generated schemas.
