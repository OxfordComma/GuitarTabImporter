'use client'
import { Group, Progress, Text } from '@mantine/core'

/**
 * Footer status shared by the Library and Projects pages.
 *  - label / error: from useOperation()
 *  - syncStatus: Spotify sync progress { current, total, label }
 *  - children: shown when idle with no error (e.g. "Saved · Open in Docs")
 */
export default function StatusFooter({ label, error, syncStatus, children }) {
	return (
		<Group h="100%" px="xs" gap="xs" justify='flex-end' align='center' wrap="nowrap">
			{label && <Text size="sm" truncate="end">{label}</Text>}
			{error && <Text size="sm" c="red" truncate="end" title={error}>{error}</Text>}
			{!label && !error && children}
			{syncStatus?.total > 0 && (
				<Group w="fit-content" gap="xs" wrap="nowrap">
					<Text size="sm" truncate="end">{syncStatus.label}</Text>
					<Progress w={{ base: 100, sm: 300 }} value={(syncStatus.current / syncStatus.total) * 100} animated />
				</Group>
			)}
		</Group>
	)
}
