'use client'
import { useRef, useState } from 'react'

/**
 * Runs one user-triggered operation at a time (save, delete, add tab, ...) and tracks
 * its progress label and error for display in the footer.
 *
 *   const op = useOperation()
 *   await op.run({ label: 'Saving...', failure: 'Save failed' }, async (setLabel) => { ... })
 *
 * run() never throws: it returns true on success, false on failure (error is in op.error),
 * and false without running if another operation is still in progress.
 */
export function useOperation() {
	const [busy, setBusy] = useState(false)
	const [label, setLabel] = useState('')
	const [error, setError] = useState(null)
	const busyRef = useRef(false) // state updates are async; the ref blocks double clicks immediately

	async function run({ label: initialLabel = '', failure = 'Failed' }, operation) {
		if (busyRef.current) return false
		busyRef.current = true
		setBusy(true)
		setError(null)
		setLabel(initialLabel)
		try {
			await operation(setLabel)
			return true
		}
		catch (e) {
			console.error(`${failure}:`, e)
			setError(`${failure}: ${e.message}`)
			return false
		}
		finally {
			busyRef.current = false
			setBusy(false)
			setLabel('')
		}
	}

	return { busy, label, error, run }
}
