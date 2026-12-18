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

const date = new Date().toISOString().slice(0, 'yyyy-mm-dd'.length);

// TibiaData answers each world from a cache, so a world asked soon after tibia.com’s
// daily update can still come back with an earlier day’s stats. Those are exactly the
// world’s last saved file (`latest.json`) again, race by race; two real days never are.
// Such an answer is not saved, and the next scheduled run asks for that world again.
const entriesOf = (stats) => JSON.stringify(stats.killstatistics.entries);
const readJson = async (path) => {
	try {
		return JSON.parse(await fs.readFile(path, 'utf8'));
	} catch {
		return null;
	}
};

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
	const previous = await readJson(`${worldPath(world)}/latest.json`);
	if (previous && entriesOf(previous) === entriesOf(stats)) {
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
	console.log(`TibiaData still has an earlier day’s stats for ${notYet.length} world(s), to try again later: ${notYet.join(', ')}`);
}
