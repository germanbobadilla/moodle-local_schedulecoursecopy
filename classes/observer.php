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

namespace local_schedulecoursecopy;

use local_schedulecoursecopy\local\job_manager;
use local_schedulecoursecopy\task\finish_copy;

/**
 * Event observers for the Schedule Course Copy plugin.
 *
 * @package    local_schedulecoursecopy
 * @copyright  2026 German Bobadilla, MA
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class observer {
    /**
     * When Moodle restores one of our copies, queue a finish_copy task so the job is
     * finished (and revealed, if due) within about a minute, instead of waiting for the
     * next run of the scheduled task.
     *
     * The job is not finished here: this event fires partway through Moodle's copy task,
     * before it sets the new course's visibility and enrolments.
     *
     * @param \core\event\course_restored $event The event.
     * @return void
     */
    public static function course_restored(\core\event\course_restored $event): void {
        global $DB;

        $enabled = get_config('local_schedulecoursecopy', 'revealimmediately');
        if ($enabled !== false && !$enabled) {
            return;
        }

        try {
            $jobid = $DB->get_field('local_schedulecoursecopy_job', 'id', [
                'newcourseid' => $event->objectid,
                'status' => job_manager::STATUS_COPYING,
            ], IGNORE_MULTIPLE);
            if (!$jobid) {
                return;
            }

            $task = new finish_copy();
            $task->set_custom_data(['jobid' => (int) $jobid, 'tries' => 0]);
            \core\task\manager::queue_adhoc_task($task);
        } catch (\Throwable $e) {
            // Never break a restore; the scheduled task will still pick the job up.
            debugging('Failed to queue finish_copy task: ' . $e->getMessage(), DEBUG_DEVELOPER);
        }
    }
}
