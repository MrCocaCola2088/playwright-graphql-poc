import { Page, Locator, expect } from '@playwright/test';

export class ProjectsPage {
  readonly page: Page;
  readonly projectsTable: Locator;
  readonly createProjectButton: Locator;
  readonly projectNameInput: Locator;
  readonly saveProjectButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.projectsTable = page.getByTestId('projects-table');
    this.createProjectButton = page.getByTestId('create-project-btn');
    this.projectNameInput = page.getByTestId('project-name-input');
    this.saveProjectButton = page.getByTestId('save-project-btn');
  }

  async goto() {
    await this.page.getByRole('link', { name: /projects/i }).click();
    await expect(this.projectsTable).toBeVisible();
  }

  async createProject(name: string) {
    await this.createProjectButton.click();
    await this.projectNameInput.fill(name);
    await this.saveProjectButton.click();
  }
}
