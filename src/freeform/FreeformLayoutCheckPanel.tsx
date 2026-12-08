import { t } from '../i18n'
import { CloseIcon } from '../ui/icons'
import { isFixableLayoutIssue, type LayoutIssue, type LayoutIssueKind } from './layoutFixes'

interface FreeformLayoutCheckPanelProps {
  open: boolean
  checking: boolean
  issues: LayoutIssue[] | null
  error: string | null
  onClose: () => void
  onRerun: () => void
  onSelectIssue: (issue: LayoutIssue) => void
  onFixIssue: (issue: LayoutIssue) => void
  onFixAll: () => void
}

const KIND_LABELS: Record<LayoutIssueKind, string> = {
  'text-overflow': '文字溢出',
  'text-overlap': '文字重叠',
  'covered-text': '文字遮挡',
  'off-page': '超出画布',
  'low-contrast': '对比度低',
  'sample-text': '残留示例字',
  'empty-text': '空文本框',
  'image-failed': '图片失效',
  'path-overflow': '路径越界',
  'empty-path': '空图形路径',
  'tiny-qrcode': '二维码过小',
  'low-contrast-qrcode': '二维码对比度低',
  'progress-label-overflow': '进度标签溢出',
  'data-clipped': '数据截断',
  'misalignment': '轻微未对齐',
  'edge-margin': '贴边过近',
  'tiny-text': '字号偏小',
  'too-many-fonts': '字体过多',
  'too-many-colors': '字色过多',
  'weak-heading': '层级偏弱',
  'empty-band': '大片留白',
  'empty-frame': '空图框',
}

export function FreeformLayoutCheckPanel({
  open,
  checking,
  issues,
  error,
  onClose,
  onRerun,
  onSelectIssue,
  onFixIssue,
  onFixAll,
}: FreeformLayoutCheckPanelProps) {
  if (!open) return null

  const list = issues ?? []
  const fixableCount = list.filter(isFixableLayoutIssue).length

  return (
    <aside
      className="layout-check-panel"
      role="region"
      aria-label={t('排版体检')}
      data-testid="layout-check-panel"
    >
      <div className="layout-check-head">
        <div className="layout-check-title-group">
          <h3>{t('排版体检')}</h3>
          {issues !== null && !checking && (
            <span className={list.length === 0 ? 'layout-check-badge is-clean' : 'layout-check-badge'}>
              {list.length === 0 ? t('全部通过') : t('{n} 处问题', { n: list.length })}
            </span>
          )}
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('关闭面板')}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>

      <div className="layout-check-toolbar">
        <button
          type="button"
          className="ghost"
          data-testid="layout-check-rerun"
          disabled={checking}
          onClick={onRerun}
        >
          {checking ? t('体检中…') : t('重新体检')}
        </button>
        {fixableCount > 0 && (
          <button
            type="button"
            className="accent"
            data-testid="layout-check-fix-all"
            disabled={checking}
            onClick={onFixAll}
          >
            {t('一键修复 ({n})', { n: fixableCount })}
          </button>
        )}
      </div>

      <div className="layout-check-body">
        {checking && (
          <p className="layout-check-empty">{t('正在按导出精度扫描全部页面…')}</p>
        )}
        {!checking && error && (
          <p className="layout-check-error">{error}</p>
        )}
        {!checking && !error && issues !== null && list.length === 0 && (
          <div className="layout-check-pass" data-testid="layout-check-pass">
            <strong>{t('排版很干净')}</strong>
            <p>{t('未发现裁字、重叠、遮挡、低对比度或对齐偏差，可以直接导出。')}</p>
          </div>
        )}
        {!checking && !error && list.length > 0 && (
          <ul className="layout-check-list">
            {list.map((issue, idx) => {
              const fixable = isFixableLayoutIssue(issue)
              return (
                <li key={`${issue.slideId}-${issue.kind}-${issue.nodeId ?? idx}`} className="layout-check-item">
                  <button
                    type="button"
                    className="layout-check-item-main"
                    data-testid={`layout-check-issue-${issue.kind}`}
                    onClick={() => onSelectIssue(issue)}
                  >
                    <span className="layout-check-meta">
                      <span className="layout-check-page">{t('第 {n} 页', { n: issue.page })}</span>
                      <span className="layout-check-kind">{t(KIND_LABELS[issue.kind])}</span>
                      {issue.node && <span className="layout-check-node">{issue.node}</span>}
                    </span>
                    <span className="layout-check-msg">{issue.message}</span>
                  </button>
                  {fixable && (
                    <button
                      type="button"
                      className="ghost layout-check-fix-one"
                      data-testid={`layout-check-fix-${issue.kind}`}
                      onClick={() => onFixIssue(issue)}
                    >
                      {t('修复')}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
