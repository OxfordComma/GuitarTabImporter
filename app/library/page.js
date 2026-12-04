'use client'
import { useState, useContext, useEffect, useRef } from 'react'
import Header from '@/components/Header';
import { TabsContext } from 'components/Context.js'

import { Anchor, AppShell, Box, Button, Flex, Group, Indicator, Menu, NavLink, NumberInput, Stack, Text, Textarea, Modal, TextInput, Select, Checkbox, Progress, Burger, LoadingOverlay, CloseButton } from '@mantine/core';
import { useScrollIntoView } from '@mantine/hooks';
import { sortBy, orderBy, filter } from 'lodash';
import { useForm } from '@mantine/form';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import { IconCheck, IconTriangle, IconTriangleInverted } from '@tabler/icons-react';
import Editor from '@/components/Editor';

import { updateSpotifyPlaylist } from '@/lib/spotify';
import { requestJson } from '@/lib/request';
import { useOperation } from '@/lib/useOperation';
import StatusFooter from '@/components/StatusFooter';

import { formatRawTabs, getTabStaff, getChordList  } from '@/lib/tabhelper';


function EditModal({ opened, close, tab, saveTab, isNewTab }) {
	const form = useForm({
		initialValues: {
			_id: undefined,
			artistName: "",
			capo: 0,
			columnSplit: 50,
			createdTime: new Date(),
			draft: true,
			fontSize: 9,
			googleDocsId: "",
			holiday: false,
			lastUpdatedTime: new Date(),
			songName: "",
			tabText: "",
			tuning: "EADGBe"
		}
	});

	// Load the form each time the modal opens: blank for a new tab, otherwise the current tab
	useEffect(() => {
		if (!opened) return;
		if (isNewTab || !tab) {
			form.reset();
		}
		else {
			form.setValues({
				_id: tab?._id ?? undefined,
				artistName: tab?.artistName ?? "",
				capo: tab?.capo ?? 0,
				columnSplit: tab?.columnSplit ?? 50,
				createdTime: new Date(tab?.createdTime) ?? new Date(),
				draft: tab?.draft ?? true,
				fontSize: tab?.fontSize ?? 9,
				googleDocsId: tab?.googleDocsId ?? "",
				holiday: tab?.holiday ?? false,
				lastUpdatedTime: new Date(tab?.lastUpdatedTime) ?? new Date(),
				songName: tab?.songName ?? "",
				tabText: tab?.tabText ?? "",
				tuning: tab?.tuning ?? "EADGBe"
			});
		}
	}, [opened]);

	return (
		<Modal opened={opened} onClose={close} title="Edit Tab" centered>
			<form onSubmit={form.onSubmit((values) => { saveTab(values); close() })}>
				<Stack>
					<TextInput label="Song Name" key={form.key('songName')} {...form.getInputProps('songName')} />
					<TextInput label="Artist Name" key={form.key('artistName')} {...form.getInputProps('artistName')} />
					<Select label="Tuning" key={form.key('tuning')} {...form.getInputProps('tuning')} data={['EADGBe', 'EbAbDbGbBbeb', 'DADGBe', 'DADF#Ad']} />
					<NumberInput label="Capo" key={form.key('capo')} {...form.getInputProps('capo')} />
					<Checkbox label="Draft" defaultChecked={(tab && 'draft' in tab) ? tab['draft'] : true} key={form.key('draft')} {...form.getInputProps('draft')} />
					{isNewTab && (
						<Textarea
							label="Tab text"
							description="Optional: paste the raw tab here"
							autosize
							minRows={4}
							maxRows={10}
							key={form.key('tabText')}
							{...form.getInputProps('tabText')}
						/>
					)}
					<Group justify="flex-end" mt="md">
						<Button type='submit'>Save</Button>
					</Group>
				</Stack>
			</form>
		</Modal>
	)
}


function DeleteModal({ opened, close, tab, deleteTab }) {
	const form = useForm({
		initialValues: {
			name: `${tab?.songName} - ${tab?.artistName}`,
		}
	});


	return (
		<Modal opened={opened} onClose={close} title="Delete Tab" centered>
			Are you sure you would like to delete the tab {`${tab?.songName} - ${tab?.artistName}`}?
			<form onSubmit={form.onSubmit((values) => deleteTab(tab))}>
				<Group justify="flex-end" mt="md">
					<Button type='submit' color='red'>Delete</Button>
				</Group>
			</form>
		</Modal>
	)
}

export default function Home({
}) {
	let {
		userTabs, setUserTabs
	} = useContext(TabsContext)

	const [tabs, setTabs] = useState([]);
	const [activeTab, setActiveTab] = useState();

	// Ids of tabs with unsaved changes, so each keeps its indicator after switching away
	const [unsavedIds, setUnsavedIds] = useState(() => new Set());
	const modified = !!activeTab?._id && unsavedIds.has(activeTab._id);
	// Google Doc id of the most recent successful save, for the "Saved · Open in Docs" status
	const [savedDocId, setSavedDocId] = useState(null);
	const saveShortcutRef = useRef(null);
	const [sortStatus, setSortStatus] = useState({ 
		columnName: 'lastUpdatedTime',
		columnAccessor: d => new Date(d['lastUpdatedTime']),
		direction: 'desc',
	});
	const [filterStatus, setFilterStatus] = useState({ });
	const [search, setSearch] = useState('');
	const searchInputRef = useRef(null);
	const [isNewTab, setIsNewTab] = useState(false);
	// const [editorText, setEditorText] = useState("")
    const [syncStatus, setSyncStatus] = useState({ current: 0, total: 0, label: '' });
	// Save/delete progress and errors, shown in the footer
	const op = useOperation();
	
	const editorTextRef = useRef("");

	const [editModalOpened, editModalHandlers] = useDisclosure();
	const [deleteModalOpened, deleteModalHandlers] = useDisclosure();
	const [sidebarOpened, sidebarHandlers] = useDisclosure(true);
	// Below the navbar's 'xs' breakpoint the tab list covers the whole screen (phones)
	const isPhone = useMediaQuery('(max-width: 36em)');

	const { scrollIntoView, targetRef, scrollableRef } = useScrollIntoView({
		duration: 200,
		offset: 20, // Gives it some "breathing room" from the top/bottom
		cancelable: true,
	});

	useEffect(() => {
		let sortedTabs = [];
		if (sortStatus.columnName === "artistName") {
			sortedTabs = orderBy(userTabs, ['artistName', 'songName'], [sortStatus?.direction])
		}
		else {
			sortedTabs = orderBy(userTabs, sortStatus?.columnAccessor, [sortStatus?.direction])
		}
		let filteredTabs = filter(sortedTabs, filterStatus?.filterFunction)

		// Search song and artist names, ignoring case
		const query = search.trim().toLowerCase()
		if (query) {
			filteredTabs = filteredTabs.filter(t =>
				`${t['songName']} ${t['artistName']}`.toLowerCase().includes(query)
			)
		}
		setTabs(filteredTabs)
	}, [sortStatus, filterStatus, userTabs, search]);
	

	useEffect(() => {
    if (activeTab?._id && tabs.length > 0) {
        // A tiny delay (even 0ms) pushes the execution to the end of the 
        // event loop, ensuring the DOM is stable and the sort is finished.
        const frame = requestAnimationFrame(() => {
            scrollIntoView({ alignment: 'center' });
        });
        
        return () => cancelAnimationFrame(frame);
    }
}, [activeTab?._id, tabs, scrollIntoView]);


	async function saveTab(saveObj) {
		// Decide from the data itself, not the isNewTab UI flag, so a stale flag can't blank an existing doc
		const isNew = !saveObj._id;

		saveObj = {
			// Keep fields the edit form doesn't cover (e.g. columns) when editing an existing tab
			...(isNew ? {} : activeTab),
			...saveObj,
			// A new tab starts with whatever was pasted into the New dialog
			tabText: isNew ? (saveObj.tabText ?? "") : editorTextRef.current,
			lastUpdatedTime: new Date(),
		}

		// On failure the editor and unsaved indicator are left as they are, so nothing is lost
		await op.run({ label: 'Exporting Tab...', failure: 'Save failed' }, async (setLabel) => {
			// Export to Google Docs first. If it fails, stop: saving without a doc id
			// would make the next save create a duplicate Google Doc.
			const exportedDocument = await requestJson(`api/document`, {
				method: 'PUT',
				body: JSON.stringify({ tab: saveObj })
			})
			if (!exportedDocument?.id) {
				throw new Error('Google Docs export did not return a document id.')
			}

			saveObj = {
				...saveObj,
				googleDocsId: exportedDocument.id,
			}
			setLabel('Saving Tab...')

			if (isNew) {
				const savedTab = await requestJson(`api/tab`, {
					method: 'POST',
					body: JSON.stringify({ tab: saveObj })
				})

				saveObj = {
					...saveObj,
					'_id': savedTab['insertedId'],
				}

				setUserTabs(
					[saveObj, ...userTabs]
				)
				editorTextRef.current = saveObj.tabText

				setActiveTab(saveObj)
				if (isPhone) sidebarHandlers.close(); // show the new tab's editor
			}
			else {
				await requestJson(`api/tab?id=${saveObj['_id']}`, {
					method: 'PUT',
					body: JSON.stringify({ tab: saveObj })
				})

				setUserTabs(
					userTabs.map(t => t['_id'] === saveObj['_id'] ? saveObj : t)
				)

				setActiveTab(saveObj)
			}

			setIsNewTab(false)
			markSaved(saveObj['_id'])
			setSavedDocId(saveObj.googleDocsId)
		})
	}

	async function deleteTab(deleteObj) {
		deleteModalHandlers.close();

		await op.run({ label: 'Deleting Tab...', failure: 'Delete failed' }, async () => {
			await requestJson(`api/tab?id=${deleteObj['_id']}`, { method: 'DELETE' })

			// The tab record is gone now, so update the list even if the doc cleanup below fails
			setUserTabs(
				userTabs.filter(t => t['_id'] !== deleteObj['_id'])
			)
			markSaved(deleteObj['_id']) // nothing left to save
			setActiveTab();

			try {
				await requestJson(`api/document`, {
					method: 'DELETE',
					body: JSON.stringify({ record: deleteObj })
				})
			}
			catch (e) {
				if (e.status !== 404) { // already gone from Drive is fine
					throw new Error(`the tab was deleted, but its Google Doc could not be removed (${e.message})`)
				}
			}
		})
	}

	function markUnsaved(id) {
		if (!id) return;
		setUnsavedIds(prev => prev.has(id) ? prev : new Set(prev).add(id));
	}

	function markSaved(id) {
		setUnsavedIds(prev => {
			if (!prev.has(id)) return prev;
			const next = new Set(prev);
			next.delete(id);
			return next;
		});
	}

	// Warn before reloading/closing the page while any tab has unsaved changes
	useEffect(() => {
		if (unsavedIds.size === 0) return;
		const onBeforeUnload = (event) => {
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener('beforeunload', onBeforeUnload);
		return () => window.removeEventListener('beforeunload', onBeforeUnload);
	}, [unsavedIds]);

	// ⌘S / Ctrl+S saves the current tab. The ref always holds the latest state.
	useEffect(() => {
		saveShortcutRef.current = () => {
			if (activeTab && !op.busy && !editModalOpened) saveTab(activeTab);
		};
	});
	useEffect(() => {
		const onKeyDown = (event) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
				event.preventDefault(); // don't open the browser's "Save page" dialog
				saveShortcutRef.current?.();
			}
			// ⌘F / Ctrl+F jumps to the tab search. Pressed again while in the search box,
			// it falls through to the browser's own Find (e.g. to search within a tab).
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f'
				&& document.activeElement !== searchInputRef.current) {
				event.preventDefault();
				sidebarHandlers.open();
				searchInputRef.current?.focus();
				searchInputRef.current?.select();
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	}, []);

	// Run a text transform (formatting tools) on the editor text and mark the tab as modified
	function applyTool(transform) {
		if (!activeTab) return;
		const newText = transform(editorTextRef.current);
		editorTextRef.current = newText;
		setActiveTab({ ...activeTab, tabText: newText });
		markUnsaved(activeTab._id);
	}

	function changeFontSize(delta) {
		setActiveTab({ ...activeTab, fontSize: activeTab.fontSize + delta });
		markUnsaved(activeTab._id);
	}

	function newMenu() {
		setIsNewTab(true)
		editModalHandlers.open()
	}

	function editMenu() {
		editModalHandlers.open()
	}

	function saveMenu() {
		saveTab(activeTab)
	}

	async function updateSpotifyPlaylistMenu() {
		let profile;
		try {
			profile = await requestJson(`/api/profile`)
		}
		catch (e) {
			setSyncStatus({ label: `Spotify sync failed: couldn't load your profile (${e.message})`, current: 0, total: 1 })
			return
		}

		await updateSpotifyPlaylist({
			name: 'Library',
			tabs: userTabs,
			playlistId: profile?.spotifyPlaylistId,
			// Remember the new library playlist on the profile
			onPlaylistCreated: (spotifyPlaylistId) => requestJson(`/api/profile`, {
				method: 'PUT',
				body: JSON.stringify({ profile: { spotifyPlaylistId } })
			}),
			setStatus: setSyncStatus,
		})
	}

	return (
		<AppShell
			h="100dvh"
			style={{ overflow: 'hidden' }}
			header={{ height: 50 }}
			navbar={{
				width: 300,
				breakpoint: 'xs',
				collapsed: { mobile: !sidebarOpened, desktop: !sidebarOpened },
			}}
			footer={{
				height: 25
			}}
		>
			<AppShell.Header>
				<Group h="100%" >
					<Burger ml={5} opened={sidebarOpened} onClick={() => sidebarHandlers.toggle() } />
					<Header />
				</Group>
			</AppShell.Header>

			<AppShell.Navbar >
				<AppShell.Section>
					<Group gap={1} justify='start' wrap='nowrap'>
					<Menu position='bottom-start' shadow="md" color="#4B0082">
						<Menu.Target>
							<Button size='xs'>file</Button>
						</Menu.Target>

						<Menu.Dropdown>
							<Menu.Item
								onClick={() => newMenu()}
							>
								New
							</Menu.Item>
							<Menu.Item
								onClick={() => editMenu()}
								disabled={!activeTab}
							>
								Edit
							</Menu.Item>
							<Menu.Item
								// onClick={() => importMenu()}
								disabled
							>
								Import
							</Menu.Item>
							<Menu.Item
								onClick={() => saveMenu()}
								disabled={activeTab === undefined}
							>
								Save
							</Menu.Item>
							<Menu.Item
								color="red"
								onClick={() => deleteModalHandlers.open()}
								disabled={activeTab === undefined}
							>
								Delete
							</Menu.Item>
							
						</Menu.Dropdown>
					</Menu>

					<Menu position='bottom-start' shadow="md" color="#4B0082">

						<Menu.Target>
							<Button size='xs'>social</Button>
						</Menu.Target>
						<Menu.Dropdown>
						<Menu.Item
							onClick={() => window.open(`https://docs.google.com/document/d/${activeTab['googleDocsId']}/edit`)}
							disabled={activeTab === undefined}
						>
							Open in Docs
						</Menu.Item>
						<Menu.Item
							onClick={() => updateSpotifyPlaylistMenu() }
							disabled={userTabs.length === 0}
						>
							Update Spotify playlist
						</Menu.Item>
						</Menu.Dropdown>

					</Menu>

					<Menu position='bottom-start' shadow="md" color="#4B0082">
						<Menu.Target>
							<Button size='xs'>tools</Button>
						</Menu.Target>
						<Menu.Dropdown>
							<Menu.Item
								onClick={() => applyTool(text => formatRawTabs(text, 2))}
								disabled={!activeTab}
							>
								Format 2 chords per line
							</Menu.Item>
							<Menu.Item
								onClick={() => applyTool(text => formatRawTabs(text, 4))}
								disabled={!activeTab}
							>
								Format 4 chords per line
							</Menu.Item>
							<Menu.Item
								onClick={() => applyTool(text => `${text}\n${getTabStaff()}`)}
								disabled={!activeTab}
							>
								Add tab staff
							</Menu.Item>
							<Menu.Item
								onClick={() => applyTool(text => `${text}\n${getChordList(text).join('\t')}`)}
								disabled={!activeTab}
							>
								Create chord list
							</Menu.Item>
							<Menu.Item
								// onClick={() => newCollectionMenu()}
								disabled
							>
								Convert chords to tabs
							</Menu.Item>
							<Menu.Item
								// onClick={() => newCollectionMenu()}
								disabled
							>
								Toggle two column mode
							</Menu.Item>
						</Menu.Dropdown>
					</Menu>
					
					<Menu position='bottom-start' shadow="md" color="#4B0082">
						<Menu.Target>
							<Button size='xs'>sort</Button>
						</Menu.Target>
						<Menu.Dropdown>
							<Menu.Item
								onClick={() => { 
									setSortStatus({})
									scrollIntoView();
								}}
								rightSection={Object.keys(sortStatus).length === 0 && (<IconCheck size={12}/>)}
							>
								None
							</Menu.Item>
							<Menu.Item
								onClick={() => {
									setSortStatus({
										columnName: 'artistName',
										columnAccessor: 'artistName',
										direction: sortStatus?.['direction'] === 'asc' ? 'desc' : 'asc'
									})
									scrollIntoView();
								}}
								rightSection={
									sortStatus?.columnName ==='artistName' && sortStatus?.['direction'] === 'asc' && (<IconTriangleInverted size={12}/>) || 
									sortStatus?.columnName ==='artistName' && sortStatus?.['direction'] === 'desc' && (<IconTriangle size={12}/>)
								}
							>
								Artist
							</Menu.Item>
							<Menu.Item
								onClick={() => {
									setSortStatus({
										columnName: 'songName',
										columnAccessor: 'songName',
										direction: sortStatus?.['direction'] === 'asc' ? 'desc' : 'asc'
									})
									scrollIntoView();
								}}
								rightSection={
									sortStatus?.columnName ==='songName' && sortStatus?.['direction'] === 'asc' && (<IconTriangleInverted size={12}/>) || 
									sortStatus?.columnName ==='songName' && sortStatus?.['direction'] === 'desc' && (<IconTriangle size={12}/>)
								}
							>
								Song
							</Menu.Item>
							<Menu.Item
								onClick={() => {
									setSortStatus({
										columnName: 'createdTime',
										columnAccessor: d => new Date(d['createdTime']),
										direction: sortStatus?.['direction'] === 'asc' ? 'desc' : 'asc'
									})
									scrollIntoView();
								}}
								rightSection={
									sortStatus?.columnName ==='createdTime' && sortStatus?.['direction'] === 'asc' && (<IconTriangle size={12}/>) || 
									sortStatus?.columnName ==='createdTime' && sortStatus?.['direction'] === 'desc' && (<IconTriangleInverted size={12}/>)
								}
							>
								Created
							</Menu.Item>
							<Menu.Item
								onClick={() => {
									setSortStatus({
										columnName: 'lastUpdatedTime',
										columnAccessor: d => new Date(d['lastUpdatedTime']),
										direction: sortStatus?.['direction'] === 'asc' ? 'desc' : 'asc'
									})
									scrollIntoView();
								}}
								rightSection={
									sortStatus?.columnName ==='lastUpdatedTime' && sortStatus?.['direction'] === 'asc' && (<IconTriangle size={12}/>) || 
									sortStatus?.columnName ==='lastUpdatedTime' && sortStatus?.['direction'] === 'desc' && (<IconTriangleInverted size={12}/>)
								}
							>
								Last modified
							</Menu.Item>
						</Menu.Dropdown>
					</Menu>

					<Menu position='bottom-start' shadow="md" color="#4B0082">
						<Menu.Target>
							<Button size='xs'>filter</Button>
						</Menu.Target>
						<Menu.Dropdown>
							<Menu.Sub openDelay={120} closeDelay={150}>
								<Menu.Sub.Target>
									<Menu.Sub.Item>capo</Menu.Sub.Item>
								</Menu.Sub.Target>

								<Menu.Sub.Dropdown>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs)
											setFilterStatus({ })
										}}
										rightSection={Object.keys(filterStatus).length === 0 && (<IconCheck size={12}/>)}
									>
										all
									</Menu.Item>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs.filter(t => t['capo'] && t['capo'] > 0))
											setFilterStatus({ 
												columnAccessor: 'capo',
												filterFunction: t => Number(t['capo']) > 0,
											})
										}}
										rightSection={filterStatus?.columnAccessor === 'capo' && (<IconCheck size={12}/>)}
									>
										yes
									</Menu.Item>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs.filter(t => t['capo'] === 0 || t['capo']))
											setFilterStatus({
												columnAccessor: 'no capo',
												// No capo, or a capo of 0 (stored as a number or text)
												filterFunction: t => !(Number(t['capo']) > 0)
											})
										}}
										rightSection={filterStatus?.columnAccessor === 'no capo' && (<IconCheck size={12}/>)}
										
									>
										no
									</Menu.Item>
								</Menu.Sub.Dropdown>
							</Menu.Sub>
							<Menu.Sub openDelay={120} closeDelay={150}>
								<Menu.Sub.Target>
									<Menu.Sub.Item>tuning</Menu.Sub.Item>
								</Menu.Sub.Target>

								<Menu.Sub.Dropdown>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs)
											setFilterStatus({ })
										}}
										rightSection={Object.keys(filterStatus).length === 0 && (<IconCheck size={12}/>)}
									>
										all
									</Menu.Item>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs.filter(t => t['tuning'] && t['tuning'] === 'EADGBe'))
											setFilterStatus({
												columnAccessor: 'tuning EADGBe',
												filterFunction: t => t['tuning'] && t['tuning'] === 'EADGBe',
											})
										}}
										rightSection={filterStatus?.columnAccessor === 'tuning EADGBe' && (<IconCheck size={12}/>)}
									>
										Standard
									</Menu.Item>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs.filter(t => t['tuning'] && t['tuning'] === 'EbAbDbGbBbeb'))
											setFilterStatus({
												columnAccessor: 'tuning EbAbDbGbBbeb',
												filterFunction: t => t['tuning'] && t['tuning'] === 'EbAbDbGbBbeb',
											})
										}}
										rightSection={filterStatus?.columnAccessor === 'tuning EbAbDbGbBbeb' && (<IconCheck size={12}/>)}
									>
										1/2 Step Down
									</Menu.Item>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs.filter(t => t['tuning'] && t['tuning'] === 'DADGBe'))
											setFilterStatus({
												columnAccessor: 'tuning DADGBe',
												filterFunction: t => t['tuning'] && t['tuning'] === 'DADGBe',
											})
										}}
										rightSection={filterStatus?.columnAccessor === 'tuning DADGBe' && (<IconCheck size={12}/>)}
									>
										Drop D
									</Menu.Item>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs.filter(t => t['tuning'] && t['tuning'] === 'DADF#Ad'))
											setFilterStatus({
												columnAccessor: 'tuning DADF#AD',
												filterFunction: t => t['tuning'] && t['tuning'] === 'DADF#Ad',
											})
										}}
										rightSection={filterStatus?.columnAccessor === 'tuning DADF#AD' && (<IconCheck size={12}/>)}
									>
										DADF#AD
									</Menu.Item>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs.filter(t => t['tuning'] && !['EADGBe', 'EbAbDbGbBbeb', 'DADGBe', 'DADF#Ad'].includes(t['tuning'])))
											setFilterStatus({
												columnAccessor: 'tuning other',
												filterFunction: t => t['tuning'] && !['EADGBe', 'EbAbDbGbBbeb', 'DADGBe', 'DADF#Ad'].includes(t['tuning']),
											})
										}}
										rightSection={filterStatus?.columnAccessor === 'tuning other' && (<IconCheck size={12}/>)}
									>
										Other
									</Menu.Item>
								</Menu.Sub.Dropdown>
							</Menu.Sub>
							
							<Menu.Sub openDelay={120} closeDelay={150}>
								<Menu.Sub.Target>
									<Menu.Sub.Item>draft</Menu.Sub.Item>
								</Menu.Sub.Target>

								<Menu.Sub.Dropdown>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs)
											setFilterStatus({ })
										}}
										rightSection={Object.keys(filterStatus).length === 0 && (<IconCheck size={12}/>)}
									>
										all
									</Menu.Item>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs.filter(t => t['tuning'] && t['tuning'] === 'EADGBe'))
											setFilterStatus({
												columnAccessor: 'is draft',
												filterFunction: t => t['draft'],
											})
										}}
										rightSection={filterStatus?.columnAccessor === 'is draft' && (<IconCheck size={12}/>)}
									>
										yes
									</Menu.Item>
									<Menu.Item
										onClick={() => {
											// setTabs(userTabs.filter(t => t['tuning'] && t['tuning'] === 'EADGBe'))
											setFilterStatus({
												columnAccessor: 'is not draft',
												filterFunction: t => !t['draft'],
											})
										}}
										rightSection={filterStatus?.columnAccessor === 'is not draft' && (<IconCheck size={12}/>)}
									>
										no
									</Menu.Item>
								</Menu.Sub.Dropdown>
							</Menu.Sub>
						</Menu.Dropdown>
					</Menu>
					</Group>
					<TextInput
						mt={6}
						mx={5}
						size="xs"
						placeholder="Search songs or artists"
						aria-label="Search tabs"
						ref={searchInputRef}
						value={search}
						onChange={(event) => setSearch(event.currentTarget.value)}
						rightSection={search && <CloseButton size="sm" aria-label="Clear search" onClick={() => setSearch('')} />}
					/>
				</AppShell.Section>

				<AppShell.Section h="100%" ref={scrollableRef} style={{ overflowY: 'scroll' }}>
					{tabs.map(tab => (
						<NavLink
							key={tab['_id']}
							ref={activeTab && (tab['_id'] === activeTab['_id']) ? targetRef : null}
							label={
								<Indicator offset={5} color='red' disabled={!unsavedIds.has(tab['_id'])}>
									<Stack gap={0}>
										<Text fz="14">{tab['songName']}</Text>
										<Text fz="12">{tab['artistName']}</Text>
									</Stack>
								</Indicator>
							}
							// leftSection={<IconSettings size={16} stroke={1.5} />}
							onClick={() => {
								// Keep unsaved changes (text, font size) in the tab list. activeTab may be a copy
							// (tools and font size replace it), so write back by id rather than mutating it.
							if (activeTab && modified) {
								const unsaved = { ...activeTab, tabText: editorTextRef.current };
								setUserTabs(userTabs.map(t => t['_id'] === activeTab['_id'] ? unsaved : t));
							}
								setActiveTab(tab);
								editorTextRef.current = tab['tabText']
								// On phones the list covers the editor, so get out of the way
								if (isPhone) sidebarHandlers.close();
							}}
							active={activeTab && tab['_id'] === activeTab['_id']}
						/>
					))}
				</AppShell.Section>
			</AppShell.Navbar>

			<AppShell.Main h="100%" >
				<AppShell.Section>
					<Group gap="xs" px={15} py={4} wrap="nowrap" style={{ borderBottom: '1px solid var(--app-shell-border-color)' }} h="auto">
						{activeTab && <Group gap={4} wrap="nowrap">
							{/* compact-md keeps these big enough to tap */}
							<Button size="compact-md" onClick={() => changeFontSize(-0.5)} aria-label="Decrease font size">-</Button>
							<Text miw={32} m={0} ta="center">{activeTab?.fontSize}</Text>
							<Button size="compact-md" onClick={() => changeFontSize(0.5)} aria-label="Increase font size">+</Button>
						</Group>}
						<Group flex={1} justify='center' miw={0}>
							<Text truncate="end">
								{activeTab && `${activeTab['songName'].replaceAll(/[ ',.]/g, '').toLowerCase()}.${activeTab['artistName'].replaceAll(/[ ',.]/g, '').toLowerCase()}.tab`}
							</Text>
						</Group>
						<Group ml="auto" gap="xs" wrap="nowrap">
							{activeTab && activeTab['capo'] > 0 && (<Text>capo {activeTab['capo']} </Text>)}
							{activeTab && activeTab['tuning'] && (<Text>{activeTab['tuning']} </Text>)}
						</Group>
					</Group>
				</AppShell.Section>

				<AppShell.Section h="95%" grow pos="relative" style={{ overflow: 'none' }}>
					{/* Overlay instead of unmounting, so the editor keeps its text if a save fails */}
					<LoadingOverlay visible={op.busy} />
					<Editor
						key={activeTab?.['_id']}
						initialText={activeTab?.tabText ?? ""}
						fontSize={activeTab?.['fontSize']}
						disabled={op.busy}
						onTextChange={(val) => {
							editorTextRef.current = val;
							markUnsaved(activeTab?._id);
						}}
					/>
				</AppShell.Section>

				<EditModal
					opened={editModalOpened}
					close={() => { editModalHandlers.close(); setIsNewTab(false); }}
					tab={activeTab}
					saveTab={saveTab}
					isNewTab={isNewTab}
				/>
				<DeleteModal
					opened={deleteModalOpened}
					close={deleteModalHandlers.close}
					tab={activeTab}
					deleteTab={deleteTab}
				/>
			</AppShell.Main>

			<AppShell.Footer>
				<StatusFooter label={op.label} error={op.error} syncStatus={syncStatus}>
					{!modified && savedDocId && activeTab?.googleDocsId === savedDocId && (
						<Text size="sm" truncate="end">
							Saved ✓ · <Anchor href={`https://docs.google.com/document/d/${savedDocId}/edit`} target="_blank" rel="noopener noreferrer">Open in Docs</Anchor>
						</Text>
					)}
				</StatusFooter>
			</AppShell.Footer>
		</AppShell>

	);
}
