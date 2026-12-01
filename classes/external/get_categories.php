<?php
// This file is part of Moodle - https://moodle.org/
//
// Moodle is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// Moodle is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with Moodle.  If not, see <https://www.gnu.org/licenses/>.

namespace local_schedulecoursecopy\external;

use core_external\external_api;
use core_external\external_function_parameters;
use core_external\external_multiple_structure;
use core_external\external_single_structure;
use core_external\external_value;
use local_schedulecoursecopy\local\category_manager;
use local_schedulecoursecopy\local\job_report;

/**
 * Web service: the plugin's category tree (for example campus / program / leaf), so a
 * report can offer any level as a filter for local_schedulecoursecopy_get_jobs.
 *
 * @package    local_schedulecoursecopy
 * @copyright  2026 German Bobadilla, MA
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class get_categories extends external_api {
    /**
     * No parameters.
     *
     * @return external_function_parameters
     */
    public static function execute_parameters(): external_function_parameters {
        return new external_function_parameters([]);
    }

    /**
     * Every category, in tree order: each parent before its children, siblings by name.
     *
     * @return array
     */
    public static function execute(): array {
        self::validate_context(\context_system::instance());
        job_report::require_access();

        $all = category_manager::get_all();
        $children = category_manager::get_children_map($all);
        $out = [];
        $walk = function (int $parentid, int $depth, string $path) use (&$walk, &$out, $children) {
            foreach ($children[$parentid] ?? [] as $category) {
                $id = (int) $category->id;
                $categorypath = $path === '' ? $category->name : $path . ' / ' . $category->name;
                $out[] = [
                    'id' => $id,
                    'parentid' => (int) ($category->parentid ?? 0),
                    'name' => $category->name,
                    'idnumber' => (string) ($category->idnumber ?? ''),
                    'path' => $categorypath,
                    'depth' => $depth,
                    'isleaf' => empty($children[$id]),
                    'moodlecategoryid' => (int) ($category->moodlecategoryid ?? 0),
                ];
                $walk($id, $depth + 1, $categorypath);
            }
        };
        $walk(0, 1, '');

        return ['categories' => $out];
    }

    /**
     * Describe the result.
     *
     * @return external_single_structure
     */
    public static function execute_returns(): external_single_structure {
        return new external_single_structure([
            'categories' => new external_multiple_structure(new external_single_structure([
                'id' => new external_value(PARAM_INT, 'Plugin category id, as used by get_jobs categoryid'),
                'parentid' => new external_value(PARAM_INT, 'Parent category id, 0 at the top level'),
                'name' => new external_value(PARAM_TEXT, 'Category name'),
                'idnumber' => new external_value(PARAM_RAW, 'Optional ID number, empty if unset'),
                'path' => new external_value(PARAM_TEXT, 'Full path, e.g. Main Campus / Nursing / VN'),
                'depth' => new external_value(PARAM_INT, '1 for a top level category'),
                'isleaf' => new external_value(PARAM_BOOL, 'No subcategories: courses are scheduled into it'),
                'moodlecategoryid' => new external_value(PARAM_INT,
                    'Moodle course category the copies are created in, 0 if not mapped'),
            ])),
        ]);
    }
}
