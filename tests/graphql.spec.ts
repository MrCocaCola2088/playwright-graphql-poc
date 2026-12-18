import { test, expect } from '@playwright/test';
import { LoginPage } from '../pages/LoginPage';
import { ProjectsPage } from '../pages/ProjectsPage';

/**
 * @site Navigation Context
 * -----------------------------------------------
 * Application: Multi-tenant SaaS Project Management (example)
 * Entry:       /login
 * Happy path:  /login → /dashboard → /projects → /projects/:id (detail)
 *
 * Key HTML elements & preferred selectors (prefer data-testid):
 *   - [data-testid="email-input"]              Login email field
 *   - [data-testid="password-input"]           Login password
 *   - [data-testid="submit-login"]             Login button
 *   - nav[aria-label="Main"] a[href="/projects"]  Projects navigation link
 *   - [data-testid="projects-table"]           Projects list table
 *   - [data-testid="project-row"]              Individual project row
 *   - [data-testid="create-project-btn"]       Open create modal
 *   - [data-testid="project-name-input"]       New project name field
 *   - [data-testid="save-project-btn"]         Submit create / update
 *   - [data-testid="project-detail-title"]     Detail page heading
 *
 * GraphQL endpoints typically called:
 *   - POST /graphql  operationName: GetProjects, GetProject, CreateProject, UpdateProject
 *
 * Known dynamic / flaky regions:
 *   - Toast notifications (role="status" or [data-testid="toast"])
 *   - Loading skeletons on table and detail pane
 *   - Optimistic UI updates after mutations
 *   - Real-time subscription indicators
 *
 * Agent / MCP notes:
 *   Prefer getByTestId over CSS/XPath.
 *   After login wait for navigation marker or network idle.
 *   Intercept /graphql to assert query shape, variables, and response schema.
 *   Use page.route to mock error responses and verify UI error states.
 * -----------------------------------------------
 */

test.describe('GraphQL + UI Contract', () => {
  test.beforeEach(async ({ page }) => {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login('demo@humanevolution.online', 'demo');
    await loginPage.expectLoggedIn();
  });

  test('projects list loads via GraphQL GetProjects query', async ({ page }) => {
    const projectsPage = new ProjectsPage(page);

    // Capture the GraphQL request
    const graphqlPromise = page.waitForRequest(req =>
      req.url().includes('/graphql') &&
      (req.postDataJSON()?.operationName === 'GetProjects' ||
       req.postData()?.includes('GetProjects'))
    );

    await projectsPage.goto();

    const request = await graphqlPromise;
    const body = request.postDataJSON();
    expect(body.operationName).toBe('GetProjects');
    expect(body.variables).toBeDefined();

    await expect(projectsPage.projectsTable).toBeVisible();
  });

  test('create project mutation updates UI and sends correct GraphQL payload', async ({ page }) => {
    const projectsPage = new ProjectsPage(page);
    await projectsPage.goto();

    const mutationPromise = page.waitForRequest(req =>
      req.url().includes('/graphql') &&
      req.postDataJSON()?.operationName === 'CreateProject'
    );

    await projectsPage.createProject('New GraphQL Project');

    const request = await mutationPromise;
    const body = request.postDataJSON();
    expect(body.operationName).toBe('CreateProject');
    expect(body.variables.input.name).toBe('New GraphQL Project');

    // Assert UI feedback (toast or new row)
    await expect(page.getByRole('status')).toContainText(/created|success/i);
  });

  test('handles GraphQL error response gracefully in the UI', async ({ page }) => {
    // Mock a GraphQL error for GetProjects
    await page.route('**/graphql', async route => {
      const body = route.request().postDataJSON();
      if (body?.operationName === 'GetProjects') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            errors: [{ message: 'Unauthorized', extensions: { code: 'UNAUTHENTICATED' } }],
            data: null,
          }),
        });
      } else {
        await route.continue();
      }
    });

    const projectsPage = new ProjectsPage(page);
    await projectsPage.goto();

    // UI should show an error state instead of the table
    await expect(page.getByTestId('error-banner')).toBeVisible();
    await expect(page.getByTestId('error-banner')).toContainText(/unauthorized|error/i);
  });
});
