# سجل التحديثات

Every change that goes live adds one file here, in the same pull request. It shows on the admin page, "سجل التحديثات".

`updates/<short-name>.json`:

```json
{ "kind": "n", "ar": "وصف قصير بالعربي", "en": "A short English line" }
```

- `kind`: `n` new, `i` better, `f` fix, `c` content (opened or loaded).
- No `at`: the time is taken from git when the site is built, the moment the file reached `main`.
- Do not rename or move the file later, that changes its time.
- A change made only in the database (no pull request) still adds a file, with `"at"` set to the recorded time in UTC.
