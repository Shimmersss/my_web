import { onBeforeUnmount } from 'vue'
import { useDialog } from 'naive-ui'

// Only an explicit affirmative click can authorize a mutation. A dialog is owned by
// the route that opened it, even though Naive renders the modal outside that route.
export function useConfirmation() {
  const dialog = useDialog()
  let pending
  onBeforeUnmount(() => pending?.close())

  return function confirmAction(title, content, positiveText, negativeText = '保留') {
    if (pending) return Promise.resolve(false)
    return new Promise(resolve => {
      const settle = result => {
        if (pending !== request) return
        pending = null
        resolve(result)
      }
      const dismiss = () => settle(false)
      const request = {
        close() {
          dismiss()
          modal.destroy()
        }
      }
      pending = request
      const modal = dialog.warning({
        title, content, positiveText, negativeText,
        positiveButtonProps: { type: 'error' },
        style: { width: 'min(420px, calc(100vw - 32px))', borderRadius: '16px' },
        onPositiveClick: () => settle(true),
        onNegativeClick: dismiss,
        onClose: dismiss,
        onEsc: dismiss,
        onMaskClick: dismiss,
        onAfterLeave: dismiss,
      })
    })
  }
}
