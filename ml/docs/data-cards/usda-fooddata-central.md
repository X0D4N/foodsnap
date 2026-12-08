# Data card: USDA FoodData Central (FNDDS and Foundation)

| Field | Value |
| --- | --- |
| Owner of the dataset | USDA Agricultural Research Service |
| Source | https://fdc.nal.usda.gov/ (bulk download) |
| Used for | Core nutrition table (Member 4 ingests it; Member 2 only reads names for matching evaluation) |
| Tier | 1 |
| Licence | **CC0 1.0 Universal** as stated on the FoodData Central front page (fetched 2026-12-07). The page says the data "are in the public domain and they are not copyrighted". |
| Attribution | Not legally required under CC0. The site asks users to cite FoodData Central as the source. We do so anyway. |
| Licence check | FDC page: verified. USDA policy page (https://www.usda.gov/policies-and-links): **unverified**, it returned HTTP 403 when fetched. Re-check it from a browser before a public release. |
| Downloaded in this repo | No. Raw files stay out of git; download steps belong in Member 4's ingestion README. |
| Known gaps | FNDDS covers cooked and mixed dishes; Foundation covers raw ingredients. Regional dishes (for example Indian) are poorly covered, which is why the IFCT stretch item exists. |
| Version | Record the release date of the bulk download used in the ingestion snapshot (not yet downloaded). |
