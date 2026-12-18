#!/usr/bin/env bash

date="$(date +'%Y-%m-%d')";
for world_path in data/*; do
	# Only worlds with today’s stats: the others are fetched again by a later run.
	if [ "${world_path}" != "data/_global-total" ] && [ "${world_path}" != "data/_yesterday" ] && [ -e "${world_path}/${date}.json" ]; then
		ln --symbolic --force "${date}.json" "${world_path}/latest.json";
	fi;
done;
