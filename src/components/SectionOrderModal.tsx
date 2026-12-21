import { DragDropProvider, type DragEndEvent } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { Icon } from './Icon'
import { Modal } from './Modal'

function moveArrayItem<T>(items: T[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return items
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

function SortableOrderRow({ section, title, index, summary, visible }: { section: string; title: string; index: number; summary: string; visible: boolean }) {
  const { ref, handleRef, isDragging, isDropTarget } = useSortable({
    id: section,
    index,
    transition: { duration: 190, easing: 'cubic-bezier(0.2, 0, 0, 1)', idle: true },
  })

  return (
    <div ref={ref} className={`section-order-row ${isDragging ? 'is-dragging' : ''} ${isDropTarget ? 'is-drop-target' : ''}`}>
      <button ref={handleRef} type="button" className="section-order-handle" aria-label={`拖动${title}排序。按空格开始，使用方向键移动，空格确认，Escape 取消。`} title="拖动排序">
        <Icon name="grip" size={18} />
      </button>
      <span className="section-order-number">{String(index + 1).padStart(2, '0')}</span>
      <span className="section-order-name">{title}</span>
      <span className="section-order-summary">{summary}</span>
      {!visible && <span className="section-order-hidden">预览隐藏</span>}
    </div>
  )
}

export default function SectionOrderModal({
  open,
  sectionOrder,
  visibility,
  getSectionTitle,
  getSectionSummary,
  onReorder,
  onReset,
  onClose,
}: {
  open: boolean
  sectionOrder: string[]
  visibility: Record<string, boolean>
  getSectionTitle: (section: string) => string
  getSectionSummary: (section: string) => string
  onReorder: (nextOrder: string[]) => void
  onReset: () => void
  onClose: () => void
}) {
  function handleDragEnd(event: DragEndEvent) {
    if (event.canceled) return
    const { source } = event.operation
    if (!isSortable(source) || source.initialIndex === source.index) return
    onReorder(moveArrayItem(sectionOrder, source.initialIndex, source.index))
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      dialogClassName="section-order-modal"
      labelledBy="section-order-title"
      describedBy="section-order-help"
    >
      <header className="document-modal-header">
        <h2 id="section-order-title">调整简历顺序</h2>
        <button type="button" className="modal-close" aria-label="关闭" onClick={onClose}><Icon name="close" size={19} /></button>
      </header>
      <p className="section-order-help" id="section-order-help">拖动左侧手柄调整，编辑区和预览会同步更新。</p>
      <DragDropProvider onDragEnd={handleDragEnd}>
        <div className="section-order-list">
          {sectionOrder.map((section, index) => (
            <SortableOrderRow
              key={section}
              section={section}
              title={getSectionTitle(section)}
              index={index}
              summary={getSectionSummary(section)}
              visible={visibility[section] !== false}
            />
          ))}
        </div>
      </DragDropProvider>
      <footer className="section-order-footer">
        <button type="button" className="section-order-reset" onClick={onReset}>恢复默认</button>
        <button type="button" className="section-order-done" onClick={onClose}>完成</button>
      </footer>
    </Modal>
  )
}
