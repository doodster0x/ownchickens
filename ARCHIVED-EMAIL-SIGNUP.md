# Archived email signup

This branch is the last version of the site that includes the MailerLite email signup. It is an exact copy of `main` at `86d5dd8` (December 2026 monthly check), plus this note. Nothing else was changed.

What is preserved here:

- Provider config in `site-config.js` (`signup`, provider `mailerlite`: account, embedded form id, and script URL)
- Signup boxes on the pages (`section.signup` forms with `data-signup`)
- The MailerLite loader and signup handling in `script.js`
- Signup styles in `styles.css`
- The same markup from `signup()` in `tools/layout.py`, which `tools/build_city_pages.py` inserts into city pages

To restore the signup on the live site, revert the removal pull request. Do not merge this archive branch.
