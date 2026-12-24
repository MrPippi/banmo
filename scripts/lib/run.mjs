import { checkTemplates } from './check.mjs';
import { packageTemplates } from './package.mjs';

const templateOf = (file) => file.split('/')[1];

function formatIssues(issues) {
  const files = [...new Set(issues.map(({ file }) => file))];
  const templateCount = new Set(files.map(templateOf)).size;
  const blocks = files.map((file) => {
    const lines = issues
      .filter((issue) => issue.file === file)
      .map(({ line, message }) => `  - ${line ? `第 ${line} 行：` : ''}${message}`);
    return [file, ...lines].join('\n');
  });
  return `✖ 模板檢查失敗：${templateCount} 款模板，共 ${issues.length} 個問題\n\n${blocks.join('\n')}\n`;
}

/** 檢查並打包所有模板，回傳結束碼。 */
export async function run({ rootDir, args = [], log = console.log }) {
  const { templates, issues } = await checkTemplates(rootDir);
  if (issues.length > 0) {
    log(formatIssues(issues));
    return 1;
  }
  if (args.includes('--check')) {
    log(`✔ ${templates.length} 款模板檢查通過`);
    return 0;
  }

  const packageIssues = await packageTemplates(rootDir, templates);
  if (packageIssues.length > 0) {
    log(formatIssues(packageIssues));
    return 1;
  }
  log(templates.length > 0 ? `✔ 已打包 ${templates.length} 款模板` : '目前沒有模板，略過打包');
  return 0;
}
