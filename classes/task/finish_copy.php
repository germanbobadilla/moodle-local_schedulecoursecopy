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

namespace local_schedulecoursecopy\task;

use local_schedulecoursecopy\local\job_manager;

/**
 * Adhoc task, queued when Moodle restores one of our copies, that finishes the job and
 * reveals it if due, without waiting for the scheduled task.
 *
 * If Moodle's copy task has not finished yet, it queues itself again 30 seconds later,
 * up to MAX_TRIES times. After that the scheduled task takes over.
 *
 * @package    local_schedulecoursecopy
 * @copyright  2026 German Bobadilla, MA
 * @license    http://www.gnu.org/copyleft/gpl.html GNU GPL v3 or later
 */
class finish_copy extends \core\task\adhoc_task {
    /** @var int How many times to check before leaving the job to the scheduled task. */
    const MAX_TRIES = 20;

    /** @var int Seconds between checks. */
    const RETRY_DELAY = 30;

    /**
     * Check the job, and queue another check if the copy is still running.
     *
     * @return void
     */
    public function execute() {
        $data = $this->get_custom_data();
        $jobid = (int) ($data->jobid ?? 0);
        $tries = (int) ($data->tries ?? 0);

        if (!$jobid || job_manager::check_job_now($jobid)) {
            return;
        }

        if ($tries + 1 >= self::MAX_TRIES) {
            mtrace('Schedule Course Copy: job ' . $jobid . ' still copying; leaving it to the scheduled task.');
            return;
        }

        $next = new self();
        $next->set_custom_data(['jobid' => $jobid, 'tries' => $tries + 1]);
        $next->set_next_run_time(time() + self::RETRY_DELAY);
        \core\task\manager::queue_adhoc_task($next);
    }
}
