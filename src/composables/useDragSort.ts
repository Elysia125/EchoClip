import { ref } from "vue";

/// 拖拽排序状态
export interface DragState {
  isDragging: boolean;
  dragIndex: number;
  dropIndex: number;
}

/// 使用鼠标事件（而非 HTML5 drag API）实现拖拽排序
/// HTML5 drag API 在 Tauri WebView2 中经常出现禁止符号问题
export function useDragSort(onReorder?: (fromIndex: number, toIndex: number) => void) {
  const dragState = ref<DragState>({
    isDragging: false,
    dragIndex: -1,
    dropIndex: -1,
  });

  /// 开始拖拽（由拖拽手柄的 mousedown 触发）
  function startDrag(index: number, e: MouseEvent) {
    e.preventDefault(); // 阻止文本选择
    e.stopPropagation(); // 阻止冒泡到 ClipboardItem 的 click handler
    dragState.value.isDragging = true;
    dragState.value.dragIndex = index;
    dragState.value.dropIndex = index;

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  }

  /// 鼠标移动时计算当前落点
  function onMouseMove(e: MouseEvent) {
    if (!dragState.value.isDragging) return;

    const wrappers = document.querySelectorAll(".clipboard-item-wrapper");
    let newDropIndex = -1;

    for (let i = 0; i < wrappers.length; i++) {
      const rect = wrappers[i].getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (e.clientY < midY) {
        newDropIndex = i;
        break;
      }
      // 如果鼠标在最后一个元素下方
      if (i === wrappers.length - 1) {
        newDropIndex = i;
      }
    }

    if (newDropIndex !== -1) {
      dragState.value.dropIndex = newDropIndex;
    }
  }

  /// 鼠标松开时完成排序
  function onMouseUp() {
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("mouseup", onMouseUp);

    const { dragIndex, dropIndex } = dragState.value;

    // 先重置状态
    dragState.value.isDragging = false;
    dragState.value.dragIndex = -1;
    dragState.value.dropIndex = -1;

    // 通知调用方执行重排序
    if (dragIndex !== -1 && dropIndex !== -1 && dragIndex !== dropIndex && onReorder) {
      onReorder(dragIndex, dropIndex);
    }
  }

  /// 判断某个项是否是拖拽目标（用于高亮）
  function isDropTarget(index: number): boolean {
    return dragState.value.isDragging && dragState.value.dropIndex === index && dragState.value.dragIndex !== index;
  }

  /// 判断某个项是否正在被拖拽（用于半透明效果）
  function isDragging(index: number): boolean {
    return dragState.value.isDragging && dragState.value.dragIndex === index;
  }

  return {
    dragState,
    startDrag,
    isDropTarget,
    isDragging,
  };
}
