# Publishing a LinkedIn newsletter issue

Open **LinkedIn → Studio → Newsletter**. Choose the connected profile or company Page that owns the newsletter. CIT loads this author's newsletters automatically. Select one from the dropdown, or use **Refresh** to check LinkedIn again. Create new newsletters on LinkedIn first.

Write a title and body, or use **Draft with AI** to generate a first draft. Review the optional cover and companion feed post. **Save draft** keeps the issue in **My posts**. Changing the author clears the newsletter name.

**Publish issue** asks for confirmation because subscribers may receive notifications. **Schedule** uses the date and time in your browser's time zone. Leave CIT and its worker running. The worker starts long-form publication at or after the requested time, so browser startup and LinkedIn autosave may add a delay.

The worker checks the visible author and newsletter in LinkedIn's article editor. If it cannot confirm them, check that the connected account can publish for this author, that the newsletter already exists, and that the name is unique. The dropdown stays disabled while the list is being checked. If submission is uncertain, check LinkedIn before retrying to avoid sending a duplicate issue.

The automated browser tests use simulated profile and Page editors. They do not verify live subscriber delivery.

Newsletter lists are cached separately for each connected account and company Page. The discovery worker reads the article editor�s **Publish to** section and confirms the author before saving results. It does not publish an issue. An empty list means LinkedIn exposed no newsletters for that author at the time of the check.

Newsletter verification follows the issue's published article link and checks its title, body, and newsletter name. It also checks the article management page when regular feed cards do not expose a usable post identifier. A submission that cannot be verified stops for inspection instead of sending the issue again automatically.
