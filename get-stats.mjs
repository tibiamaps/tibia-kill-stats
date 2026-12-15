import * as fs from 'node:fs/promises';

const API_URL = 'https://api.tibiadata.com/v5';

const slugify = (name) => {
	const slug = name.replaceAll(' ', '+');
	return slug;
};

const fetchJson = async (url) => {
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`TibiaData API returned HTTP ${response.status} ${response.statusText} for ${url}`);
	}
	return response.json();
};

const getWorlds = async () => {
	console.log('Getting list of Tibia worlds…');
	const data = await fetchJson(`${API_URL}/worlds`);
	const regularWorlds = data.worlds.regular_worlds;
	const worldNames = regularWorlds.map((world) => world.name);
	return worldNames;
};

const getKillStatsForWorld = async (worldName) => {
	const data = await fetchJson(`${API_URL}/killstatistics/${slugify(worldName)}`);
	console.log(`Processing kill stats for world ${worldName}…`);
	return data;
};

const doesFileExist = async (path) => {
	try {
		await fs.stat(path);
		return true;
	} catch {
		return false;
	}
};

// The moment `time` (HH:MM) on `day` (YYYY-MM-DD) in Berlin.
const berlinTime = (day, time) => {
	const asUtc = new Date(`${day}T${time}:00Z`);
	const inBerlin = new Date(asUtc.toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
	const inUtc = new Date(asUtc.toLocaleString('en-US', { timeZone: 'UTC' }));
	return new Date(asUtc - (inBerlin - inUtc));
};

const date = new Date().toISOString().slice(0, 'yyyy-mm-dd'.length);

// Tibia.com publishes the day’s kill stats around 03:00–03:15 CE(S)T, but TibiaData
// answers from a cache: an answer it took before then still holds the previous day’s
// stats, and saving it would file them under today’s date. TibiaData says when it
// took each answer (`information.timestamp`), so only answers taken after this time
// are kept; the next scheduled run tries the remaining worlds again.
const publishedBy = berlinTime(date, '03:30');

const worldPath = (world) => `./data/${world.toLowerCase()}`;
const worldNames = [];
for (const worldName of await getWorlds()) {
	if (!(await doesFileExist(`${worldPath(worldName)}/${date}.json`))) {
		worldNames.push(worldName);
	}
}
if (worldNames.length === 0) {
	console.log(`Stats for ${date} are already checked in. Nothing to do.`);
	process.exit();
}

// Kick off all requests in parallel.
const killStatsPerWorld = worldNames.map((worldName) => getKillStatsForWorld(worldName));

const notYet = [];
for await (const stats of killStatsPerWorld) {
	const world = stats.killstatistics.world;
	if (new Date(stats.information.timestamp) < publishedBy) {
		notYet.push(world);
		continue;
	}

	await fs.mkdir(worldPath(world), {
		recursive: true,
	});

	const json = JSON.stringify(stats, null, '\t') + '\n';
	await fs.writeFile(`${worldPath(world)}/${date}.json`, json);
}
if (notYet.length > 0) {
	console.log(`TibiaData still has the previous day’s stats for ${notYet.length} world(s), to try again later: ${notYet.join(', ')}`);
}
