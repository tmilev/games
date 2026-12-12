#!/usr/bin/env bash
exec cloc tools server games cpp --exclude-ext=json,xml,md,txt,svg,d --not-match-f='bundle\.js$' --exclude-dir=bin,database,screenshots "$@"
